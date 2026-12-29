// The last step of drawing the world: takes the painted scene and decides how much of it the light shows.
// Brightness falls in hard steps with dithered borders fixed to the world, then colours come from the table in colormap.ts.
import Phaser from 'phaser';
import { PALETTE, type ColorName } from '../art/palette';
import { VIEW_H, VIEW_W } from '../core/types';
import { MAP_H, MAP_W } from './LightBuffer';
import { NAMES, STEPS, TABLE_ROWS, TINTS } from './colormap';

type Tex = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;

const at = (n: ColorName): string => `uPalette[${NAMES.indexOf(n)}]`;
const FRAG = `
#define SHADER_NAME BLACKSITE_LIGHT
precision highp float;
varying vec2 outTexCoord;
uniform sampler2D uMainSampler;
uniform sampler2D uLight;
uniform sampler2D uCones;
uniform sampler2D uSurface;
uniform sampler2D uTable;
uniform vec3 uPalette[${NAMES.length}];
uniform vec2 uCam;      // world pixel at the top left of the screen
uniform vec2 uOrigin;   // world pixel at the top left of the light maps
uniform vec2 uRoom;     // room size in pixels
uniform float uAlarm;   // 1 while an alarm runs: red is then the beacons
uniform sampler2D uActor;
uniform vec4 uBody;     // the player's picture in the world: x, y, w, h (w = 0: none)
uniform vec4 uBodyUv;   // and where it is in its texture: u0, v0, u1, v1

uniform sampler2D uFogMap; // one pixel per tile: R how much fog may lie there, G,B the tall thing drawn over it (tiles down to its foot, height)
uniform float uFog;     // 0 clear .. 1 settled
uniform float uDrift;   // seconds, moves the fog
uniform vec2 uEye;      // where the player stands

/** How much of each step is spent on its dithered border. */
const float SPREAD = 0.34;
const vec2 VIEW = vec2(${VIEW_W}.0, ${VIEW_H}.0);
const vec2 MAP = vec2(${MAP_W}.0, ${MAP_H}.0);

float bayer2(vec2 p) { p = mod(p, 2.0); return p.x < 0.5 ? (p.y < 0.5 ? 0.0 : 3.0) : (p.y < 0.5 ? 2.0 : 1.0); }
/** 4x4 ordered dither, 0..1 */
float bayer(vec2 p) { return (bayer2(p) * 4.0 + bayer2(floor(p * 0.5)) + 0.5) / 16.0; }
/** The same without its sparsest patterns: a border goes 1/8, 1/4, 1/2, 3/4, 7/8 and never leaves stray specks. */
float tidy(float d) { return clamp((floor(d * 8.0) + 0.5) / 8.0, 0.1875, 0.8125); }

/** Brightness to step number. Step 3 starts at 0.34: exactly where the simulation starts to count you as lit. */
float stepOf(float b) {
  if (b < 0.06) return b / 0.06;
  if (b < 0.16) return 1.0 + (b - 0.06) / 0.10;
  if (b < 0.34) return 2.0 + (b - 0.16) / 0.18;
  if (b < 0.70) return 3.0 + (b - 0.34) / 0.36;
  if (b < 1.08) return 4.0 + (b - 0.70) / 0.38;
  return 5.0 + min(0.5, b - 1.08);
}
vec4 cones(vec2 at) { return texture2D(uCones, (at - uOrigin + 0.5) / MAP); }
float coneIn(vec4 c, float mood) { return mood < 0.5 ? c.r : mood < 1.5 ? c.g : c.b; }
vec4 table(float colour, float tint, float level) {
  return texture2D(uTable, vec2((colour + 0.5) / ${NAMES.length}.0, (tint * ${STEPS}.0 + level + 0.5) / ${TABLE_ROWS}.0));
}
/** Which palette colour was painted here. */
float paletteIndex(vec3 src) {
  vec3 q = floor(src * 31.875 + 0.0625);
  return floor(texture2D(uTable, vec2((q.r + 0.5) / ${NAMES.length}.0, (${TINTS.length * STEPS}.0 + q.b * 32.0 + q.g + 0.5) / ${TABLE_ROWS}.0)).r * 255.0 + 0.5);
}

/** The lowest step a colour can be drawn at, because it gives off light of its own. */
float selfLit(float colour) { return floor(texture2D(uTable, vec2((colour + 0.5) / ${NAMES.length}.0, 0.5 / ${TABLE_ROWS}.0)).a * 8.0 + 0.1); }

/** Outline of a cone in the brightest or darkest tone of its mood. */
vec3 edge(float mood, float bright) {
  vec3 hi = mood < 0.5 ? ${at('glow')} : mood < 1.5 ? ${at('amber3')} : ${at('red3')};
  vec3 lo = mood < 0.5 ? ${at('teal0')} : mood < 1.5 ? ${at('amber0')} : ${at('red0')};
  return bright > 0.5 ? hi : lo;
}

/** Is this pixel the player, and not something standing in front of them? */
bool isPlayer(vec2 w, vec3 src) {
  vec2 at = (w - uBody.xy + 0.5) / max(uBody.zw, 1.0);
  if (uBody.z < 1.0 || at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) return false;
  vec4 body = texture2D(uActor, mix(uBodyUv.xy, uBodyUv.zw, at));
  vec3 d = abs(body.rgb - src);
  return body.a > 0.5 && d.r + d.g + d.b < 0.02;
}

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Thickness of the freezing fog over a spot on the floor, 0 to about 1.2. Long low banks that drift past each other. */
float fogAt(vec2 at) {
  float room = texture2D(uFogMap, (floor(at / 16.0) + 0.5) * 16.0 / uRoom).r;
  if (room < 0.02) return 0.0;
  float n = noise(at * vec2(0.021, 0.046) + uDrift * vec2(-0.10, 0.025)) * 0.62 + noise(at * vec2(0.055, 0.105) + uDrift * vec2(0.13, -0.05) + 7.0) * 0.38;
  n = smoothstep(0.22, 0.78, n);
  // Clear around the player. The banks decide where that ends, so tongues reach in and gaps reach out.
  float open = clamp((distance(at, uEye) - 50.0 - (1.0 - n) * 42.0) / 20.0, 0.0, 1.0);
  // It comes and goes bank by bank, thin places first.
  float here = clamp(uFog * 1.7 - (1.0 - n) * 0.7, 0.0, 1.0);
  return open * here * room * (0.36 + 0.86 * n);
}

void main() {
  vec2 p = floor(outTexCoord * VIEW);
  p.y = VIEW.y - 1.0 - p.y;
  vec2 w = p + uCam;
  if (w.x < 0.0 || w.y < 0.0 || w.x >= uRoom.x || w.y >= uRoom.y) { gl_FragColor = vec4(uPalette[0], 1.0); return; }
  vec3 src = texture2D(uMainSampler, outTexCoord).rgb;
  float colour = paletteIndex(src);
  vec4 s = texture2D(uSurface, (w + 0.5) / uRoom);
  vec2 from = w + floor(s.rg * 255.0 + 0.5) - 128.0;
  bool isFloor = s.a > 0.9, isFace = s.a > 0.6 && s.a < 0.75, isBlock = s.a > 0.35 && s.a < 0.5;

  vec4 L = texture2D(uLight, (from - uOrigin + 0.5) / MAP) * 2.0;
  vec4 there = cones(from);
  float teal = there.a * 2.0;
  float total = L.r + L.g + L.b + teal;
  // Beacons colour a place without lighting it: shadow stays shadow during an alarm, as it does for the simulation.
  total = uAlarm > 0.5 ? max(total, min(total + L.a, 0.28)) : total + L.a;
  // The glow around the player and the drones shows what is there, but never makes a place look lit.
  if (there.b < 0.2) total = max(total, min(there.b * 5.0, 0.3));
  float d1 = bayer(w), d2 = bayer(w.yx + vec2(1.0, 2.0));
  float level = clamp(floor(stepOf(total * s.b) + (tidy(d1) - 0.5) * SPREAD), 0.0, 5.0);

  // Where two kinds of light meet they are interleaved, not blended.
  // The steep power keeps that to a narrow border. Red wins easily, so alarm beams stay solid.
  vec4 W = L * L * vec4(1.0, 1.0, 1.0, 5.0); W *= W;
  float Wt = teal * teal; Wt *= Wt;
  float pickAt = tidy(d2) * (W.r + W.g + W.b + W.a + Wt);
  float tint = pickAt < W.r ? 0.0 : pickAt < W.r + W.g ? 1.0 : pickAt < W.r + W.g + W.b ? 2.0 : pickAt < W.r + W.g + W.b + W.a ? 3.0 : 4.0;
  if (total < 0.02) tint = 0.0;
  // Alarm light is a deep red that only burns bright close to the beacon, so a red cone still stands out in it.
  if (tint > 2.5 && tint < 3.5) level = min(level, L.a + (d1 - 0.5) * 0.2 > 0.62 ? 4.0 : 3.0);

  // Quarantine beacons: amber over whatever is there. In darkness they show shapes, never enough to look lit,
  // and wherever there is alarm red they give way to it.
  float amber = there.g < 0.2 ? there.g / 0.06 : 0.0;
  if (amber > 0.0 && L.a < 0.05 && amber > tidy(d2) * 0.45 + (level > 2.5 ? 0.12 : 0.0)) {
    tint = 8.0;
    level = clamp(level, 2.0, 4.0);
  }

  bool me = isPlayer(w, src);
  float own = selfLit(colour);

  // Freezing fog lies on whatever is there and takes the same light. It is low: walls and shelves rise out of it,
  // it thins in a drone's lamp, and marks and signal lights shine through.
  bool fogged = false;
  if (uFog > 0.0 && !me && own < 2.5) {
    vec2 foot = from;
    float high = isFloor ? 0.0 : max(0.0, (from.y - w.y - 2.0) / 1.4);
    bool lies = isFloor || ((isFace || isBlock) && from.x == w.x && from.y >= w.y);
    vec4 cell = texture2D(uFogMap, (floor(w / 16.0) + 0.5) * 16.0 / uRoom);
    if (cell.g > 0.0) {
      float base = (floor(w.y / 16.0) + floor(cell.g * 255.0 + 0.5)) * 16.0, up = base - 1.0 - w.y;
      if (up <= cell.b * 255.0) { foot = vec2(w.x, base + 2.0); high = up; lies = true; }
    }
    float fog = lies ? fogAt(foot) - high * 0.045 : 0.0;
    // The lamp is on the floor, the body hovers above it: both stay half visible.
    float over = cones(w + vec2(0.0, 15.0)).b;
    float lamp = max(there.b < 0.2 ? there.b : 0.0, over < 0.2 ? over : 0.06);
    fog *= 1.0 - 0.62 * min(1.0, lamp / 0.05);
    fogged = fog > 0.42 + (tidy(d1) - 0.5) * 0.5 && (own < 1.0 || d1 < 0.5);
    if (fogged) {
      float tone = fog + (tidy(d2) - 0.5) * 0.2;
      colour = tone > 1.0 ? ${NAMES.indexOf('frost')}.0 : tone > 0.72 ? ${NAMES.indexOf('mist')}.0 : ${NAMES.indexOf('haze')}.0;
      if (tint == 2.0) colour -= 1.0; // warm light has fewer tones up here, so use the lower ones
      own = 0.0;
      level = min(level, 3.0); // never dazzling: beams and lamps stay the brightest things in it
    }
  }

  // Detection cones. On a wall they only spill a little way up from where they meet it.
  vec2 at = from;
  float up = 0.0;
  if (isFace) { up = floor((from.y - w.y - 2.0) / 1.4 + 0.5); at.y = from.y - floor(up * 0.4); }
  // In fog a beam is a soft shape: its border scatters and has no outline.
  if (fogged && isFloor) at += floor((vec2(d1, d2) - 0.5) * 9.0);
  vec4 C = cones(at);
  float mood = C.b > 0.2 ? 2.0 : C.g > 0.2 ? 1.0 : 0.0;
  float v = coneIn(C, mood);
  if (!me && v > 0.2 && (isFloor || (isFace && up < 12.0 - d1 * 9.0) || isBlock)) {
    bool inner = v > 0.6;
    bool band = inner ? v > 0.85 : v > 0.4;
    float tone = 5.0 + mood;
    float low = 1.0;
    if (fogged) colour = min(colour, ${NAMES.indexOf('mist')}.0);
    else if (isFloor) {
      low = min(min(coneIn(cones(at + vec2(1.0, 0.0)), mood), coneIn(cones(at - vec2(1.0, 0.0)), mood)),
                min(coneIn(cones(at + vec2(0.0, 1.0)), mood), coneIn(cones(at - vec2(0.0, 1.0)), mood)));
    }
    if (inner) {
      // Solid colour, brighter than its surroundings whatever they are.
      tint = tone;
      level = band ? 5.0 : 4.0;
      if (low < 0.6) { gl_FragColor = vec4(edge(mood, 1.0), 1.0); return; }
    } else {
      if (d1 < (band ? 0.82 : 0.5)) { tint = tone; level = clamp(level, 1.0, band ? 4.0 : 3.0); }
      // Light and dark dots in turn: one of them stands out on any floor.
      if (low < 0.2) { gl_FragColor = vec4(edge(mood, mod(w.x + w.y, 2.0)), 1.0); return; }
    }
  }

  // The player is always easy to find: never darker than painted, and in their own colours under alarm light and in cones.
  // Only the figure is lifted; the floor around it stays as dark as it is.
  if (me) {
    if (level < 3.0 || tint == 3.0 || tint == 8.0) tint = 0.0;
    level = max(level, colour == ${NAMES.indexOf('iron2')}.0 ? 3.0 : 4.0); // iron2 is their hair in the dark
  }

  // Screens, status lights and sparks give off their own light.
  if (own > level || (own >= 3.0 && tint > 4.5 && tint < 7.5)) { level = max(own, min(level, 4.0)); tint = 0.0; }

  gl_FragColor = vec4(table(colour, tint, level).rgb, 1.0);
}`;

const rgb = new Float32Array(NAMES.flatMap((n) => [PALETTE[n] >> 16, (PALETTE[n] >> 8) & 255, PALETTE[n] & 255].map((v) => v / 255)));

export class LightPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  static readonly KEY = 'BlacksiteLight';
  light: Tex | null = null;
  cones: Tex | null = null;
  surface: Tex | null = null;
  table: Tex | null = null;
  fogMap: Tex | null = null;
  /** The player's picture this frame, or null while they are out of sight. */
  body: Phaser.GameObjects.Image | null = null;
  alarm = false;
  /** Freezing fog: how much of it there is, how far it has drifted, and who it parts around. */
  fog = 0; drift = 0; eyeX = 0; eyeY = 0;
  originX = 0; originY = 0; roomW = 1; roomH = 1;

  constructor(game: Phaser.Game) { super({ game, name: LightPipeline.KEY, fragShader: FRAG }); }

  override onDraw(target: Phaser.Renderer.WebGL.RenderTarget): void {
    if (this.light && this.cones && this.surface && this.table) {
      this.set1i('uLight', 1); this.set1i('uCones', 2); this.set1i('uSurface', 3); this.set1i('uTable', 4);
      this.currentShader.set3fv('uPalette', rgb as unknown as number[]);
      // Read the camera now, not when the maps were drawn: a screen shake may have moved it by a few pixels since.
      const cam = this.gameObject as Phaser.Cameras.Scene2D.Camera;
      this.set2f('uCam', Math.floor(cam.scrollX), Math.floor(cam.scrollY));
      this.set2f('uOrigin', this.originX, this.originY);
      this.set2f('uRoom', this.roomW, this.roomH);
      this.set1f('uAlarm', this.alarm ? 1 : 0);
      const b = this.body, f = b?.frame, actor = f?.glTexture;
      this.set1i('uActor', actor ? 5 : 4);
      if (b && f && actor) {
        this.set4f('uBody', Math.round(b.x - b.displayOriginX), Math.round(b.y - b.displayOriginY), f.width, f.height);
        this.set4f('uBodyUv', f.u0, f.v0, f.u1, f.v1);
        this.bindTexture(actor, 5);
      } else this.set4f('uBody', 0, 0, 0, 0);
      this.set1i('uFogMap', this.fogMap ? 6 : 4);
      this.set1f('uFog', this.fogMap ? this.fog : 0); this.set1f('uDrift', this.drift); this.set2f('uEye', this.eyeX, this.eyeY);
      if (this.fogMap) this.bindTexture(this.fogMap, 6);
      this.bindTexture(this.light, 1); this.bindTexture(this.cones, 2); this.bindTexture(this.surface, 3); this.bindTexture(this.table, 4);
      this.gl.activeTexture(this.gl.TEXTURE0);
    }
    this.bindAndDraw(target);
  }

  /** One of these is made per room. Phaser means to free its uniform records but walks them as a list, which they are not. */
  override destroy(): this {
    type Uniform = { location: Phaser.Renderer.WebGL.Wrappers.WebGLUniformLocationWrapper };
    for (const s of this.shaders ?? []) for (const u of Object.values((s.uniforms ?? {}) as unknown as Record<string, Uniform>)) this.renderer.deleteUniformLocation(u.location);
    return super.destroy();
  }
}
