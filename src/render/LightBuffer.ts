// Draws light as geometry into two small off-screen maps, one pixel per world pixel:
//   light: R cold, G white, B warm, A red          (added up, half scale so two lamps can overlap)
//   cones: R calm, G wary, B alarm, A teal light   (cones overwrite, never add, so overlaps stay readable)
//          B below 0.2 is glow: the faint light around the player and the drones. It never adds to real light.
//          G below 0.2 is the amber of the quarantine beacons: a colour laid over whatever light there is.
// Shapes come from castFan, brightness from the same falloff the simulation uses.
import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from '../core/types';

/** Extra world shown around the view: wall faces at the bottom edge borrow light from floor below the screen. */
export const MARGIN = 56;
export const MAP_W = VIEW_W + MARGIN * 2;
export const MAP_H = VIEW_H + MARGIN * 2;

type Renderer = Phaser.Renderer.WebGL.WebGLRenderer;
type Tex = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
type Fbo = Phaser.Renderer.WebGL.Wrappers.WebGLFramebufferWrapper;
type Program = Phaser.Renderer.WebGL.Wrappers.WebGLProgramWrapper;

const VERT = `
precision highp float;
attribute vec2 aPos;
uniform vec2 uOrigin;
varying vec2 vWorld;
void main() {
  vWorld = aPos;
  vec2 p = (aPos - uOrigin) / vec2(${MAP_W}.0, ${MAP_H}.0) * 2.0 - 1.0;
  gl_Position = vec4(p, 0.0, 1.0);
}`;
const LIGHT_FRAG = `
precision highp float;
varying vec2 vWorld;
uniform vec3 uLamp;    // x, y, radius (0 = even light)
uniform vec4 uPower;   // per channel
uniform vec4 uBlade;   // blades, phase, share of each blade that is lit, brightness in between
uniform float uFlat;   // 0 = real falloff, 1 = even circle with a soft rim
void main() {
  float b = 1.0;
  if (uLamp.z > 0.0) {
    vec2 d = vWorld - uLamp.xy;
    float t = length(d) / uLamp.z;
    if (t >= 1.0) discard;
    b = mix((1.0 - t * t) * (1.0 - t * 0.35), 1.0 - smoothstep(0.55, 1.0, t), uFlat);
    if (uBlade.x > 0.0) b *= fract((atan(d.y, d.x) - uBlade.y) * uBlade.x / 6.2831853) < uBlade.z ? 1.0 : uBlade.w;
  }
  gl_FragColor = uPower * b * 0.5;
}`;
const CONE_FRAG = `
precision highp float;
varying vec2 vWorld;
uniform vec3 uLamp;    // x, y, inner 1 / outer 0
uniform vec4 uScan;    // band spacing, travel, band width share, radius of the bright core
void main() {
  float d = length(vWorld - uLamp.xy);
  float band = d < uScan.w || (uScan.x > 0.0 && fract(d / uScan.x - uScan.y) < uScan.z) ? 1.0 : 0.0;
  gl_FragColor = vec4(uLamp.z > 0.5 ? mix(0.7, 1.0, band) : mix(0.3, 0.5, band));
}`;

interface Shader { program: Program; handle: WebGLProgram | null; pos: number; u: Record<string, WebGLUniformLocation | null> }

export interface Lamp {
  x: number; y: number; r: number;
  /** cold, white, warm, red */
  power: [number, number, number, number];
  teal: number;
  glow: number;
  amber: number;
  blades: number; phase: number; duty: number; between: number;
  flat: boolean;
}

/** A polygon stored in the vertex buffer. */
export interface Shape { start: number; count: number }

export class LightBuffer {
  private static shared = new WeakMap<Renderer, LightBuffer>();
  /** Shaders and maps are kept for the whole game, not rebuilt per room. */
  static for(renderer: Renderer): LightBuffer {
    let b = this.shared.get(renderer);
    if (!b) { b = new LightBuffer(renderer); this.shared.set(renderer, b); }
    return b;
  }

  readonly light: Tex;
  readonly cones: Tex;
  private readonly lightFbo: Fbo;
  private readonly coneFbo: Fbo;
  private readonly lamp: Shader;
  private readonly cone: Shader;
  private readonly vbo: Phaser.Renderer.WebGL.Wrappers.WebGLBufferWrapper;
  private readonly verts = new Float32Array(1 << 16);
  private used = 0;
  private active: Shader | null = null;
  private ox = 0;
  private oy = 0;

  private constructor(private readonly renderer: Renderer) {
    const gl = renderer.gl;
    const map = (): Tex => renderer.createTexture2D(0, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, undefined, MAP_W, MAP_H, false);
    this.light = map(); this.cones = map();
    this.lightFbo = renderer.createFramebuffer(MAP_W, MAP_H, this.light, false);
    this.coneFbo = renderer.createFramebuffer(MAP_W, MAP_H, this.cones, false);
    const shader = (frag: string): Shader => ({ program: renderer.createProgram(VERT, frag), handle: null, pos: -1, u: {} });
    this.lamp = shader(LIGHT_FRAG); this.cone = shader(CONE_FRAG);
    this.vbo = renderer.createVertexBuffer(this.verts.buffer, gl.DYNAMIC_DRAW);
    renderer.currentProgram = null as never;
  }

  // ---- shapes, rebuilt every frame from cached polygons
  reset(): void { this.used = 0; }
  /** Closed ring around a centre (castFan with a full circle). */
  ring(cx: number, cy: number, poly: number[]): Shape {
    const start = this.used / 2, v = this.verts;
    if (this.used + poly.length + 4 > v.length) return { start: 0, count: 0 };
    v[this.used++] = cx; v[this.used++] = cy;
    for (let i = 0; i < poly.length; i++) v[this.used++] = poly[i];
    v[this.used++] = poly[0]; v[this.used++] = poly[1];
    return { start, count: this.used / 2 - start };
  }
  /** Polygon whose first point is the origin (castFan with an arc), or a rectangle. */
  fan(poly: number[]): Shape {
    const start = this.used / 2;
    if (this.used + poly.length > this.verts.length) return { start: 0, count: 0 };
    for (let i = 0; i < poly.length; i++) this.verts[this.used++] = poly[i];
    return { start, count: poly.length / 2 };
  }
  rect(x: number, y: number, w: number, h: number): Shape { return this.fan([x, y, x + w, y, x + w, y + h, x, y + h]); }

  // ---- drawing
  begin(originX: number, originY: number): void {
    const r = this.renderer, gl = r.gl;
    this.ox = originX; this.oy = originY;
    r.pipelines.clear();
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.disable(gl.STENCIL_TEST);
    gl.viewport(0, 0, MAP_W, MAP_H);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo.webGLBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.verts.subarray(0, this.used), gl.DYNAMIC_DRAW);
    for (const f of [this.coneFbo, this.lightFbo]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.webGLFramebuffer);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE);
    this.active = null;
  }
  private use(s: Shader, names: string[]): void {
    if (this.active === s) return;
    const gl = this.renderer.gl;
    gl.useProgram(s.program.webGLProgram);
    if (s.handle !== s.program.webGLProgram) { // first use, or the context was lost and rebuilt
      s.handle = s.program.webGLProgram;
      s.pos = gl.getAttribLocation(s.handle!, 'aPos');
      for (const n of ['uOrigin', ...names]) s.u[n] = gl.getUniformLocation(s.handle!, n);
    }
    gl.enableVertexAttribArray(s.pos);
    gl.vertexAttribPointer(s.pos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(s.u.uOrigin, this.ox, this.oy);
    this.active = s;
  }
  drawLamp(shape: Shape, l: Lamp): void {
    if (shape.count < 3) return;
    const gl = this.renderer.gl, s = this.lamp;
    this.use(s, ['uLamp', 'uPower', 'uBlade', 'uFlat']);
    gl.uniform3f(s.u.uLamp, l.x, l.y, l.r);
    gl.uniform4f(s.u.uBlade, l.blades, l.phase, l.duty, l.between);
    gl.uniform1f(s.u.uFlat, l.flat ? 1 : 0);
    const [a, b, c, d] = l.power;
    if (a + b + c + d > 0) { gl.uniform4f(s.u.uPower, a, b, c, d); gl.drawArrays(gl.TRIANGLE_FAN, shape.start, shape.count); }
    if (l.teal > 0 || l.glow > 0 || l.amber > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.coneFbo.webGLFramebuffer);
      gl.uniform4f(s.u.uPower, 0, l.amber * 0.12, l.glow * 0.4, l.teal);
      gl.drawArrays(gl.TRIANGLE_FAN, shape.start, shape.count);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.lightFbo.webGLFramebuffer);
    }
  }
  beginCones(): void {
    const gl = this.renderer.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.coneFbo.webGLFramebuffer);
    gl.disable(gl.BLEND);
  }
  /** mood: 0 calm, 1 wary, 2 alarm. Draw every outer part before any inner part. */
  drawCone(shape: Shape, x: number, y: number, mood: number, inner: boolean, spacing: number, travel: number, width: number): void {
    if (shape.count < 3) return;
    const gl = this.renderer.gl, s = this.cone;
    this.use(s, ['uLamp', 'uScan']);
    gl.colorMask(mood === 0, mood === 1, mood === 2, false);
    gl.uniform3f(s.u.uLamp, x, y, inner ? 1 : 0);
    gl.uniform4f(s.u.uScan, spacing, travel, width, 22);
    gl.drawArrays(gl.TRIANGLE_FAN, shape.start, shape.count);
  }
  end(): void {
    const r = this.renderer, gl = r.gl;
    gl.colorMask(true, true, true, true);
    if (this.active) gl.disableVertexAttribArray(this.active.pos);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.SCISSOR_TEST);
    r.pipelines.rebind();
  }
}
