// The two ending scenes, painted in code. Scenery is laid down once; only light, weather and people are redrawn.
import type { SfxId } from '../contracts';
import type { ColorName } from '../art/palette';
import { clamp, ease, easeInOut, PULSE } from './kit';
import { BLACKOUT } from '../audio/score';
import { grain, type Paint } from './paint';

type Play = (id: SfxId, o?: { gain?: number; pan?: number; rate?: number }) => void;
export interface Reel {
  /** Seconds before the results form comes up. */
  length: number;
  textY: number;
  lines: { at: number; hold: number; text: string }[];
  draw(p: Paint, t: number, dt: number, play: Play, calm: boolean): void;
}
const beat = (t: number): number => 0.5 + 0.5 * Math.cos((t / PULSE) * Math.PI * 2);
/** Smooth made-up hills from a few sines. */
const ridge = (x: number, a: number, b: number, c: number): number => Math.sin(x / a) * 0.5 + Math.sin(x / b + 1.7) * 0.32 + Math.sin(x / c + 4.1) * 0.18;

// ------------------------------------------------------------------ surface
/** Dark to light. Dawn is the same picture climbing this ladder. */
const RAMP: ColorName[] = ['ink', 'black', 'coal', 'navy', 'slate', 'steel', 'haze', 'mist', 'frost', 'bone', 'white'];
const tone = (i: number): ColorName => RAMP[Math.max(0, Math.min(10, Math.round(i)))];
interface Lamp { x: number; y: number; h: number; warm: ColorName; out: number; late: number }
/** The power line from the hill down to the town: pylon tops, near to far. */
const PYLONS = [[446, 96, 74], [402, 128, 42], [373, 143, 25], [352, 151, 15]] as const;
const DAWNS = 5;

/** Point along the wire, 0 at the edge of the picture and 1 in the town. */
function wire(u: number): [number, number] {
  const pts: [number, number][] = [[486, 70], ...PYLONS.map(([x, y]): [number, number] => [x, y + 2]), [334, 160]];
  const k = clamp(u, 0, 0.9999) * (pts.length - 1), i = Math.floor(k), f = k - i;
  const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
  return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * Math.abs(x1 - x0) * 0.22];
}

/**
 * The lift opens on a cold dawn. The town's lamps go out one by one because it is morning. Then something comes down
 * the power line and they all come on together, breathing. The turn falls on second 24, where the music turns too.
 */
export function surfaceScene(): Reel {
  const TURN = 24, SUN = [128, 118] as const;
  const skies: HTMLCanvasElement[] = [], lands: HTMLCanvasElement[] = [], fronts: HTMLCanvasElement[] = [];
  let leaf: HTMLCanvasElement | null = null;
  const lamps: Lamp[] = [];
  let opened = false, passed = false;
  /** Comes up from nothing at the turn and peaks two seconds later, with the music. */
  const surge = (t: number): number => (t < TURN ? 0 : 0.5 - 0.5 * Math.cos(((t - TURN) / PULSE) * Math.PI * 2));

  const sky = (p: Paint, s: number): HTMLCanvasElement => p.bake(480, 170, () => {
    [[0, 2], [30, 3], [64, 4], [94, 5], [114, 6]].forEach(([y, c], i) => {
      p.rect(0, y, 480, 170 - y, tone(c + s));
      if (i) p.dither(0, y - 9, 480, 3, tone(c + s), 3).dither(0, y - 6, 480, 3, tone(c + s), 7).dither(0, y - 3, 480, 3, tone(c + s), 12);
    });
    if (s < 3) for (let i = 0; i < 70 - s * 26; i++) p.px(Math.floor(grain(i, 1, 1) * 480), Math.floor(grain(i, 2, 1) ** 1.6 * 70), grain(i, 3, 1) > 0.6 ? 'frost' : 'mist');
    // Long flat cloud, lit from below once there is something to light it.
    for (let i = 0; i < 15; i++) {
      const w = 40 + Math.floor(grain(i, 4, 1) * 130), x = Math.floor(grain(i, 5, 1) * 520) - 50, y = 34 + Math.floor(grain(i, 6, 1) * 66), h = 1 + Math.floor(grain(i, 7, 1) * 3);
      p.rect(x, y, w, h, tone(2 + s)).rect(x + 9, y - 1, w - 28, 1, tone(2 + s)).rect(x + 14, y + h, w - 34, 1, tone(s > 1 ? 7 + s : 4 + s));
    }
  });

  const land = (p: Paint, s: number): HTMLCanvasElement => p.bake(480, 270, () => {
    const far = 3 + s * 0.75, near = 2 + s * 0.75, floor = 1 + s * 0.7;
    for (let x = 0; x < 480; x++) {
      const y1 = Math.round(112 + ridge(x, 41, 19, 7) * 13), y2 = Math.round(131 + ridge(x + 200, 63, 27, 11) * 10);
      p.rect(x, y1, 1, 90, tone(far)).px(x, y1, tone(far + 1 + (s > 2 && Math.abs(x - SUN[0]) < 90 ? 2 : 0)));
      p.rect(x, y2, 1, 90, tone(near)); if (grain(x, 1, 9) > 0.4) p.px(x, y2, tone(near + 1));
      // Far woods: a rough edge along the nearer range.
      if (grain(x, 2, 9) > 0.55) p.rect(x, y2 + 6 + Math.floor(grain(x, 3, 9) * 5), 1, 3, tone(near - 1));
    }
    p.dither(0, 146, 480, 5, tone(floor), 8).rect(0, 151, 480, 70, tone(floor));
    // Fields in strips, hedges between them.
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(grain(i, 4, 3) * 470), y = 153 + Math.floor(grain(i, 5, 3) * 52), w = 18 + Math.floor(grain(i, 6, 3) * 50), h = 2 + Math.floor((y - 150) / 14);
      const c: ColorName = s < 1 ? 'black' : s < 3 ? 'moss0' : grain(i, 7, 3) > 0.62 ? 'moss1' : 'moss0';
      p.dither(x, y, w, h, c, s < 2 ? 6 : 11).rect(x, y + h, w, 1, tone(floor - 1));
    }
    // River, holding the sky.
    for (let x = 0; x < 480; x++) {
      const y = Math.round(189 + Math.sin(x / 52) * 3 + Math.sin(x / 17)), h = 5 + Math.round(Math.sin(x / 90 + 1) * 2);
      p.rect(x, y, 1, h, tone(3 + s)).px(x, y, tone(1 + s * 0.5));
      if (grain(x >> 3, 1, 33) > 0.5) p.px(x, y + 2, tone(5 + s));
    }
    // Town, three streets deep and thickest in the middle.
    for (let row = 0; row < 3; row++) {
      const base = 163 + row * 10, c = tone(near - 0.6 - row * 0.8), day = s >= 3;
      for (let x = 168 + row * 6; x < 442 - row * 14;) {
        const mid = 1 - Math.abs(x - 306) / 150, w = 5 + Math.floor(grain(x, row, 5) * 9), h = 3 + Math.floor(grain(x, row, 6) * (4 + 13 * Math.max(0, mid)));
        p.rect(x, base - h, w, h + 3, c);
        if (grain(x, row, 7) > 0.6) p.rect(x + 1, base - h - 1, w - 2, 1, c);
        // The side towards the sun.
        if (s >= 2) p.rect(x, base - h, 1, h + 2, tone(near + (day ? 1 : 0.6))).rect(x, base - h, w, 1, tone(near + (day ? 1.4 : 0.8)));
        for (let wy = base - h + 2; wy < base - 1; wy += 3) for (let wx = x + 1; wx < x + w - 1; wx += 2) {
          p.px(wx, wy, tone(near - 2 - row * 0.6));
          if (s > 0 || grain(wx, wy, 8) > 0.44 + 0.2 * (1 - mid)) continue;
          lamps.push({ x: wx, y: wy, h: grain(wx, wy, 9) > 0.8 ? 2 : 1, warm: grain(wx, wy, 10) > 0.35 ? 'amber3' : grain(wx, wy, 11) > 0.5 ? 'amber2' : 'bone', out: 0, late: 0 });
        }
        x += w + (grain(x, row, 12) > 0.75 ? 4 : 0);
      }
    }
    // Church and water tower, so it is a place and not just a grid.
    const c = tone(near - 0.6), e = tone(near + (s >= 3 ? 1.6 : 0.6));
    p.rect(281, 140, 7, 26, c).rect(282, 136, 5, 4, c).rect(283, 131, 3, 5, c).rect(284, 126, 1, 5, c).rect(372, 148, 11, 7, c).rect(373, 147, 9, 1, c);
    for (const x of [374, 377, 380]) p.rect(x, 155, 1, 10, c);
    if (s >= 2) p.rect(281, 140, 1, 26, e).rect(283, 131, 1, 5, e).rect(372, 148, 1, 7, e);
    if (s === 0) {
      for (let i = 0; i < 26; i++) lamps.push({ x: 178 - i * 6 + Math.floor(grain(i, 1, 14) * 2), y: 172 + Math.round(Math.sin(i / 5) * 5), h: 1, warm: 'amber2', out: 0, late: 0 });
      for (let i = 0; i < 17; i++) lamps.push({ x: Math.floor(60 + grain(i, 1, 15) * 380), y: 153 + Math.floor(grain(i, 2, 15) * 7), h: 1, warm: 'amber3', out: 0, late: 0 });
      for (const l of lamps) { l.out = 13 + grain(l.x, l.y, 16) * 8; l.late = Math.hypot(l.x - 334, (l.y - 160) * 3) / 700; }
    }
    // Power line
    const steel: ColorName = tone(s * 0.6);
    for (const [x, y, h] of PYLONS) {
      const w = Math.max(2, Math.round(11 * (h / 74)));
      p.line(x - w / 2, y + h, x, y, steel).line(x + w / 2, y + h, x, y, steel);
      if (h > 20) for (let k = 1; k < 6; k++) { const yy = y + (h * k) / 6, ww = (w / 2) * (k / 6); p.line(x - ww, yy, x + ww, yy + h / 9, steel); }
      p.rect(x - w * 0.8, y + h * 0.1, w * 1.6, 1, steel).rect(x - w * 0.6, y + h * 0.24, w * 1.2, 1, steel);
      if (h > 40) p.rect(x, y, 1, h * 0.3, steel);
    }
    for (let u = 0; u < 1; u += 0.0025) { const [x, y] = wire(u); p.px(x, y, steel).px(x, y + 5 * (1 - u), steel); }
  });

  /** The hill you stand on: pines, the old perimeter fence with its gate off, and wet grass. */
  const front = (p: Paint, s: number): HTMLCanvasElement => p.bake(480, 270, () => {
    const bank = (x: number): number => Math.round(217 + ridge(x, 70, 31, 11) * 5 - Math.max(0, 120 - x) * 0.2 - Math.max(0, x - 380) * 0.13);
    const wood = tone(s * 0.45), turf: ColorName = s < 1 ? 'ink' : s < 3 ? 'black' : 'moss0';
    const pine = (x: number, h: number) => {
      const y = bank(x) + 5;
      p.rect(x, y - h, 1, h, wood);
      for (let i = 2; i < h - 5; i++) {
        const w = Math.floor(i * 0.24 * (0.55 + 0.45 * ((i % 7) / 6))) + 1;
        p.rect(x - w, y - h + i, w * 2 + 1, 1, wood);
        if (s >= 2 && i % 7 === 6) p.px(x + w, y - h + i, tone(s * 0.45 + 2));
        if (s >= 3 && i % 7 > 3) p.px(x + w - 1, y - h + i, 'moss0');
      }
    };
    pine(8, 92); pine(30, 116); pine(52, 80); pine(70, 58); pine(468, 70); pine(452, 48);
    for (let x = 0; x < 480; x++) p.rect(x, bank(x), 1, 270, turf);
    // Fence, with a gap where the gate was.
    const post = tone(1 + s), mesh = tone(s * 0.9);
    for (const [from, to] of [[84, 196], [284, 436]]) {
      for (let x = from; x <= to; x += 28) { const y = bank(x); p.rect(x, y - 19, 2, 22, post).rect(x, y - 19, 1, 22, tone(3 + s)).px(x - 1, y - 21, post).px(x - 2, y - 22, post); }
      for (let x = from; x <= to; x++) { const y = bank(x), sag = Math.sin((((x - from) % 28) / 28) * Math.PI); for (const o of [17, 11, 5]) if (o !== 11 || grain(x >> 3, 4, 40) > 0.12) p.px(x, y - o + sag, mesh); }
    }
    p.rect(118, bank(118) - 17, 17, 11, tone(2 + s)).rect(118, bank(118) - 17, 17, 1, tone(4 + s)).rect(121, bank(118) - 13, 11, 1, tone(s)).rect(121, bank(118) - 10, 7, 1, tone(s));
    // Grass: tufts over a dark bed, thinner on the path down.
    for (let row = 0; row < 12; row++) for (let i = 0; i < 150; i++) {
      const x = Math.floor((i + grain(i, row, 41)) * 3.2), y = bank(x) + 1 + row * 4 + Math.floor(grain(i, row, 42) * 3), h = 2 + Math.floor(grain(i, row, 43) * (2 + row * 0.35));
      const path = Math.abs(x - 236 + (y - 217) * 0.1) < 9 + (y - 214) * 0.5, g = grain(i, row, 44);
      if (path && g > 0.25) continue;
      const c: ColorName = s < 1 ? 'black' : s < 2 ? 'moss0' : s < 3 ? (g > 0.6 ? 'moss1' : 'moss0') : g > 0.3 ? 'moss1' : 'moss2';
      p.rect(x, y - h, 1, h, c);
      if (s >= 2 && g < 0.5) p.px(x + 1, y - h - 1, s >= 3 ? 'moss2' : 'moss1');
      if (s >= 3 && g > 0.9) p.px(x, y - h - 1, 'frost');
    }
  });

  const scenery = (p: Paint): void => {
    for (let s = 0; s < DAWNS; s++) { skies.push(sky(p, s)); lands.push(land(p, s)); fronts.push(front(p, s)); }
    // Inside face of a lift door.
    leaf = p.bake(242, 270, () => {
      p.rect(0, 0, 242, 270, 'iron1').rect(0, 0, 242, 60, 'iron2').dither(0, 60, 242, 5, 'iron2', 10).dither(0, 65, 242, 6, 'iron2', 5);
      p.dither(0, 196, 242, 74, 'iron0', 8).rect(0, 238, 242, 32, 'iron0');
      for (const y of [22, 120]) { p.rect(18, y, 206, 92, 'iron0').rect(19, y + 1, 204, 90, y < 60 ? 'iron2' : 'iron1').rect(19, y + 91, 204, 1, 'iron2').dither(19, y + 60, 204, 30, 'iron0', 4); }
      for (let i = 0; i < 26; i++) p.rect(8 + Math.floor(grain(i, 1, 22) * 220), Math.floor(grain(i, 2, 22) * 262), 1, 2 + Math.floor(grain(i, 3, 22) * 7), grain(i, 4, 22) > 0.5 ? 'iron0' : 'iron2');
      p.rect(0, 0, 4, 270, 'ink').rect(4, 0, 1, 270, 'iron3');
    });
  };
  /** Which dawn it is, and how far into the next one. Each step is short, with a rest after it. */
  const dawn = (t: number): [number, number] => {
    const at = [0, 5.2, 9.6, 14.2], i = Math.max(0, at.filter((x) => t >= x).length - 1);
    return [i, clamp((t - at[i]) / 1.8)];
  };

  return {
    length: 37.5, textY: 254,
    lines: [
      { at: 3.4, hold: 3.6, text: 'The doors open on cold air and daylight.' },
      { at: 8.4, hold: 3.8, text: 'You had forgotten how far you could see.' },
      { at: 13.6, hold: 3.6, text: 'Across the valley, a town is waking up.' },
      { at: 18.4, hold: 3.6, text: 'Its lamps go out one by one.' },
      { at: 24.8, hold: 3.2, text: 'Then every light comes on at once.' },
      { at: 28.8, hold: 3.6, text: 'On, and off. About every four seconds.' },
      { at: 33.2, hold: 3.6, text: 'You did not leave alone.' },
    ],
    draw(p, t, _dt, play, calm) {
      if (!leaf) scenery(p);
      const [stage, mix] = dawn(t), k = surge(t);
      const layer = (set: HTMLCanvasElement[]) => {
        p.stamp(set[mix >= 1 ? stage + 1 : stage], 0, 0);
        if (mix > 0 && mix < 1) p.dissolve(mix, () => { p.stamp(set[stage + 1], 0, 0); });
      };
      layer(skies);
      // The sun, coming up behind the far range.
      const rise = clamp((t - 13.5) / 9);
      if (rise > 0) {
        const y = SUN[1] + 6 - ease(rise) * 17;
        for (const [r, l] of [[46, 2], [32, 4], [21, 7], [14, 11]]) for (let dy = -r; dy < r; dy++) { const w = Math.sqrt(r * r - dy * dy) * 1.5; p.dither(SUN[0] - w, y + dy, w * 2, 1, 'white', l * clamp(rise * 2)); }
        p.disc(SUN[0], Math.round(y), 8, 'white');
      }
      layer(lands);
      // Town lights: warm and going out, then cold and all together.
      for (const l of lamps) {
        if (t < l.out) p.rect(l.x, l.y, 1, l.h, l.warm);
        else if (t >= TURN) {
          const b = surge(t - l.late);
          if (b < 0.1) continue;
          if (b > 0.45) p.rect(l.x - 1, l.y, 3, l.h, b > 0.8 ? 'cyan' : 'teal1');
          if (b > 0.8 && l.h > 1) p.rect(l.x, l.y - 1, 1, l.h + 2, 'glow');
          p.rect(l.x, l.y, 1, l.h, b > 0.7 ? 'white' : b > 0.35 ? 'glow' : 'cyan');
          if (b > 0.5 && l.y > 176) p.rect(l.x + (Math.floor(t * 3 + l.x) % 3 === 0 ? 1 : 0), 191 + (l.x % 4), 1, 1, 'white');
        }
      }
      if (t >= TURN) for (let j = 0; j < 9; j++) for (let x = 176; x < 436; x += 4) p.dither(x, 146 - j * 2, 4, 2, 'mist', k * (7 - j * 0.6) * Math.max(0, 1 - ((x - 306) / (128 - j * 8)) ** 2));
      // Red lamp on the church mast, on its own slow blink until it is not.
      p.px(284, 125, t >= TURN ? (k > 0.35 ? 'white' : 'slate') : t % 2.2 < 1.1 ? 'red2' : 'red1');
      // One car on the valley road.
      const car = 30 + t * 8.5;
      if (car < 252) p.rect(car, 184, 3, 2, 'ink').px(car + 3, 185, 'white').px(car - 1, 185, 'red2');
      // Birds on the wire, until something comes down it.
      const run = (t - (TURN - 1.6)) / 1.6;
      for (let i = 0; i < 6; i++) {
        const [bx, by] = wire(0.045 + i * 0.021), away = t - (TURN - 1.62 + i * 0.05);
        if (away < 0) p.rect(bx, by - 2, 2, 2, 'ink').px(bx + 2, by - 2, 'ink');
        else if (away < 6) {
          const x = bx - away * (34 + i * 5), y = by - 4 - away * (15 + i * 2) + Math.sin(away * 2 + i) * 3, f = Math.floor(away * 9 + i) % 4, tip = f === 0 ? 2 : f === 2 ? -1 : 0;
          p.px(x, y, 'ink');
          for (const s of [-1, 1]) p.px(x + s, y - (f < 2 ? 1 : 0), 'ink').px(x + s * 2, y - tip, 'ink');
        }
      }
      if (run > 0 && run < 1.1) for (let i = 0; i < 12; i++) { const u = run - i * 0.01; if (u > 0 && u < 1) { const [x, y] = wire(u), head = i < 2 && run < 0.5; p.rect(x, y - (head ? 1 : 0), 2, head ? 3 : 1, i < 6 ? 'white' : 'glow'); } }
      if (run > 0 && !passed) { passed = true; play('feedOn', { gain: 0.35, rate: 0.6, pan: 0.5 }); }
      // Mist in the valley, thinning as the sun reaches it.
      for (let i = 0; i < 7; i++) { const w = 100 + i * 26, x = ((i * 97 + t * (3 + i)) % (480 + w)) - w, c = tone(4 + stage + mix); p.dither(x, 176 + i * 4, w, 3, c, 7 - rise * 4).dither(x + 16, 175 + i * 4, w - 44, 1, c, 4 - rise * 2); }
      layer(fronts);
      person(p, t, k, stage + mix);
      // Eyes used to the dark need a moment.
      const glare = 1 - ease((t - 1.5) / 2.6);
      if (glare > 0) p.dither(0, 0, 480, 270, calm ? 'mist' : 'bone', (calm ? 8 : 15) * glare);
      const gap = easeInOut((t - 0.7) / 2.1), off = Math.round(gap * 244);
      if (!opened && t > 0.7) { opened = true; play('door', { rate: 0.6 }); }
      if (gap < 1) {
        p.stamp(leaf!, 240 + off, 0);
        p.ctx.save(); p.ctx.translate(240 - off, 0); p.ctx.scale(-1, 1); p.ctx.drawImage(leaf!, 0, 0); p.ctx.restore();
        if (off > 0) p.rect(239 - off, 0, 1, 270, 'white').rect(240 + off, 0, 1, 270, 'white');
      }
      if (t < 0.5) p.dither(0, 0, 480, 270, 'ink', 16 * (1 - t / 0.5));
    },
  };

  /** You, from behind, in ward cotton. The band on your wrist keeps the same time as the town. */
  function person(p: Paint, t: number, k: number, day: number): void {
    if (t < 3) return;
    const walk = clamp((t - 3) / 3.4), y = Math.round(280 - ease(walk) * 48), step = walk < 1 ? Math.floor(t * 5) % 4 : 0, x = 232;
    const breathe = walk >= 1 && t % 4 > 2 ? 1 : 0, bright = day >= 3;
    // Once the sun is up it throws your shadow down and to the right.
    if (day > 2.5) for (let i = 0; i < 26; i++) p.dither(x - 3 + i * 1.3, y - 1 + i * 0.28, 9, 2, 'ink', 11 - i * 0.3);
    const a = step === 1 ? 1 : 0, b = step === 3 ? 1 : 0;
    p.rect(x - 4, y - 10, 9, 10, 'ink');
    p.rect(x - 3, y - 9 - a, 3, 9, 'steel').rect(x + 1, y - 9 - b, 3, 9, 'slate').rect(x - 3, y - 9 - a, 1, 9, bright ? 'mist' : 'haze').rect(x - 3, y - 1 - a, 3, 1, 'skin2').rect(x + 1, y - 1 - b, 3, 1, 'skin1');
    const ty = y - 22, lit: ColorName = bright ? 'white' : 'frost', cloth: ColorName = bright ? 'frost' : 'mist', shade: ColorName = 'haze';
    p.rect(x - 7, ty, 15, 14 - breathe, 'ink').rect(x - 4, ty - 10, 9, 11, 'ink');
    p.rect(x - 4, ty, 9, 13, cloth).rect(x - 4, ty, 9, 1, lit).rect(x - 4, ty, 2, 12, lit).rect(x - 1, ty + 3, 1, 10, shade).rect(x + 3, ty + 1, 2, 12, shade).rect(x - 3, ty + 12, 8, 1, shade).rect(x + 1, ty + 7, 1, 4, shade);
    p.rect(x - 6, ty + 1, 2, 11 - breathe, lit).rect(x + 5, ty + 1, 2, 11 - breathe, shade).rect(x - 6, ty + 12 - breathe, 2, 2, 'skin2').rect(x + 5, ty + 12 - breathe, 2, 2, 'skin1');
    p.rect(x - 6, ty + 10 - breathe, 2, 2, t < TURN ? 'slate' : k > 0.6 ? 'glow' : k > 0.3 ? 'cyan' : 'teal1');
    if (t >= TURN && k > 0.75) p.px(x - 8, ty + 10 - breathe, 'cyan').px(x - 7, ty + 8 - breathe, 'cyan').px(x - 7, ty + 13 - breathe, 'cyan');
    p.rect(x - 1, ty - 2, 3, 2, 'skin1').rect(x - 3, ty - 9, 7, 7, 'amber0').rect(x - 2, ty - 10, 5, 1, 'amber0').rect(x - 3, ty - 8, 1, 5, 'amber1').rect(x - 2, ty - 9, 3, 1, 'amber1').rect(x - 2, ty - 2, 5, 1, 'amber0');
  }
}

// ------------------------------------------------------------------ blackout
type RoomKind = 'ward' | 'test' | 'bay' | 'cold' | 'check' | 'control' | 'pump' | 'lobby' | 'core';
/** The site cut open from the side. It goes out floor by floor, each floor on one of the breakers in the music. */
const CUT: { id: RoomKind; x: number; y: number; w: number; h: number; off: number }[] = [
  { id: 'check', x: 170, y: 424, w: 66, h: 34, off: BLACKOUT.buzz }, { id: 'control', x: 240, y: 424, w: 80, h: 34, off: BLACKOUT.buzz + 0.28 },
  { id: 'ward', x: 108, y: 476, w: 76, h: 40, off: BLACKOUT.strings }, { id: 'test', x: 188, y: 476, w: 62, h: 40, off: BLACKOUT.strings + 0.22 }, { id: 'bay', x: 262, y: 466, w: 78, h: 50, off: BLACKOUT.strings + 0.46 },
  { id: 'cold', x: 344, y: 476, w: 44, h: 40, off: BLACKOUT.strings + 0.68 }, { id: 'pump', x: 400, y: 462, w: 58, h: 54, off: BLACKOUT.strings + 0.92 },
  { id: 'lobby', x: 44, y: 536, w: 74, h: 36, off: BLACKOUT.machines }, { id: 'core', x: 344, y: 526, w: 114, h: 66, off: BLACKOUT.hum },
];
/** Drones on their rounds: which room, how far they go, how high they hover, and whether it is a Porter. */
const ROUNDS: { room: number; from: number; to: number; up: number; pace: number; big?: true }[] = [
  { room: 0, from: 22, to: 52, up: 15, pace: 0.5 }, { room: 1, from: 14, to: 62, up: 19, pace: 0.36 }, { room: 2, from: 10, to: 64, up: 20, pace: 0.3 },
  { room: 4, from: 14, to: 58, up: 27, pace: 0.24, big: true }, { room: 6, from: 16, to: 42, up: 43, pace: 0.4 }, { room: 8, from: 12, to: 32, up: 24, pace: 0.45 }, { room: 8, from: 82, to: 102, up: 24, pace: 0.4 },
];
const WORLD_H = 640, SHAFT = 60, TOP = 166, FLOOR = 572;
interface Shade { wall: ColorName; low: ColorName; beam: ColorName; beamAt: number; floor: ColorName; dark: ColorName; mid: ColorName; pale: ColorName; screen: ColorName; lamp: ColorName }
const SHADES: Shade[] = [
  { wall: 'black', low: 'ink', beam: 'black', beamAt: 0, floor: 'coal', dark: 'ink', mid: 'ink', pale: 'coal', screen: 'ink', lamp: 'coal' },
  { wall: 'slate', low: 'navy', beam: 'steel', beamAt: 7, floor: 'haze', dark: 'ink', mid: 'coal', pale: 'haze', screen: 'teal1', lamp: 'mist' },
  { wall: 'steel', low: 'slate', beam: 'haze', beamAt: 9, floor: 'mist', dark: 'ink', mid: 'navy', pale: 'frost', screen: 'glow', lamp: 'white' },
];

function cutaway(p: Paint, r: (typeof CUT)[number], c: Shade): void {
  const { x, y, w, h } = r, f = y + h;
  p.rect(x - 2, y - 2, w + 4, h + 5, 'ink').rect(x, y, w, h, c.wall).rect(x, y, w, 5, c.low).dither(x, y + 5, w, 3, c.low, 8).rect(x, f, w, 1, c.floor).rect(x, f + 1, w, 1, 'coal');
  const lamp = (lx: number) => {
    if (c.beamAt) for (let i = 3; i < h; i++) p.dither(lx - 3 - i * 0.45, y + i, 7 + i * 0.9, 1, c.beam, c.beamAt);
    p.rect(lx - 4, y + 1, 9, 2, c.lamp).rect(lx - 5, y, 11, 1, 'ink');
  };
  if (r.id === 'ward') {
    lamp(x + 20); lamp(x + 56);
    for (let i = 0; i < 3; i++) { const bx = x + 6 + i * 24; p.rect(bx, f - 8, 17, 3, c.pale).rect(bx, f - 11, 4, 3, c.pale).rect(bx, f - 5, 17, 1, c.dark).rect(bx + 1, f - 4, 1, 4, c.dark).rect(bx + 15, f - 4, 1, 4, c.dark).rect(bx - 1, f - 14, 1, 14, c.dark); if (i < 2) p.rect(bx + 20, y + 9, 2, h - 12, c.mid); }
  } else if (r.id === 'test') {
    lamp(x + 31);
    p.rect(x + 6, f - 20, 11, 20, c.mid).rect(x + 8, f - 18, 7, 14, c.screen).rect(x + 26, f - 9, 28, 2, c.pale).rect(x + 28, f - 7, 1, 7, c.dark).rect(x + 51, f - 7, 1, 7, c.dark).rect(x + 31, f - 14, 7, 5, c.dark).rect(x + 32, f - 13, 5, 3, c.screen).rect(x + 44, f - 12, 3, 3, c.pale);
  } else if (r.id === 'bay') {
    lamp(x + 18); lamp(x + 58);
    for (const [bx, by, bw, bh] of [[4, 12, 16, 12], [20, 12, 14, 12], [8, 24, 14, 12], [52, 14, 22, 14]]) p.rect(x + bx, f - by, bw, bh, c.mid).rect(x + bx, f - by, bw, 1, c.pale).rect(x + bx + bw - 1, f - by, 1, bh, c.dark);
    p.rect(x, y + 9, w, 2, c.dark).rect(x + 40, y + 11, 1, 14, c.dark).rect(x + 37, y + 25, 7, 2, c.dark);
  } else if (r.id === 'cold') {
    lamp(x + 22);
    p.rect(x + 4, f - 22, 12, 22, c.pale).rect(x + 6, f - 20, 8, 8, c.mid).rect(x + 28, f - 22, 12, 22, c.pale).rect(x + 30, f - 20, 8, 8, c.mid).dither(x, f - 6, w, 6, c.pale, 6);
    for (let i = 3; i < w; i += 5) p.rect(x + i, y + 5, 1, 2 + (i % 3), c.pale);
  } else if (r.id === 'check') {
    lamp(x + 33);
    p.rect(x + 8, f - 12, 12, 12, c.mid).rect(x + 8, f - 12, 12, 1, c.pale).rect(x + 30, f - 18, 1, 18, c.dark).rect(x + 44, f - 18, 1, 18, c.dark).rect(x + 30, f - 18, 15, 1, c.dark).rect(x + 56, y + 8, 5, 3, c.dark);
  } else if (r.id === 'control') {
    lamp(x + 40);
    for (let i = 0; i < 4; i++) p.rect(x + 8 + i * 16, y + 9, 13, 9, c.dark).rect(x + 9 + i * 16, y + 10, 11, 7, c.screen).rect(x + 10 + i * 16, y + 12 + (i % 2), 6, 1, c.mid);
    p.rect(x + 12, f - 8, 52, 2, c.pale).rect(x + 12, f - 6, 52, 6, c.mid).rect(x + 70, f - 15, 6, 15, c.dark);
  } else if (r.id === 'pump') {
    lamp(x + 29);
    for (const o of [4, 32]) p.rect(x + o, f - 17, 20, 17, c.mid).rect(x + o, f - 17, 20, 2, c.pale).rect(x + o + 7, f - 32, 5, 15, c.pale).rect(x + o + 11, f - 32, 1, 15, c.mid).rect(x + o + 5, f - 11, 9, 7, c.dark);
    p.rect(x + 9, f - 34, 40, 4, c.pale).rect(x + 9, f - 31, 40, 1, c.mid);
  } else if (r.id === 'lobby') {
    lamp(x + 52);
    p.rect(x + 34, f - 26, 18, 26, c.dark).rect(x + 35, f - 25, 8, 25, c.pale).rect(x + 44, f - 25, 7, 25, c.pale).rect(x + 60, f - 6, 11, 2, c.mid).rect(x + 61, f - 4, 1, 4, c.dark).rect(x + 69, f - 4, 1, 4, c.dark);
  } else {
    const cx = x + (w >> 1), cy = y + 34;
    p.rect(x + 8, y + 5, 3, h - 5, c.mid).rect(x + w - 11, y + 5, 3, h - 5, c.mid).rect(x, f - 9, w, 1, c.pale);
    for (let i = 2; i < w; i += 6) p.rect(x + i, f - 9, 1, 9, c.mid);
    p.disc(cx, cy, 25, c.dark).disc(cx, cy, 23, c.mid).disc(cx, cy, 17, c.dark).disc(cx, cy, 14, c.beamAt ? c.beam : 'black').disc(cx, cy, 9, c.pale).disc(cx, cy, 5, c.lamp);
    p.rect(cx - 25, cy - 2, 7, 5, c.pale).rect(cx + 19, cy - 2, 7, 5, c.pale).rect(cx - 2, y, 5, 10, c.pale);
  }
}

export function blackoutScene(named: boolean): Reel {
  const CLIMB = BLACKOUT.ladder, TOPPED = 24, LOBBY = 7;
  let site: HTMLCanvasElement[] = [], earth: HTMLCanvasElement | null = null, skies: HTMLCanvasElement[] = [];
  const landed = new Set<number>();

  const scenery = (p: Paint): void => {
    site = SHADES.map((c) => p.bake(480, WORLD_H, () => CUT.forEach((r) => cutaway(p, r, c))));
    earth = p.bake(480, WORLD_H, () => {
      for (let x = 0; x < 480; x++) {
        const s = surface(x);
        p.rect(x, s, 1, WORLD_H - s, 'ink').rect(x, s, 1, 2, 'moss0').rect(x, s + 2, 1, 7, 'black');
        if (grain(x, 2, 50) > 0.45) p.rect(x, s - 1 - Math.floor(grain(x, 3, 50) * 3), 1, 3, 'moss0');
        if (grain(x, 4, 50) > 0.86) p.rect(x, s - 3, 1, 2, 'moss1');
      }
      // Beds of rock, tilting a little, thinner and darker as they go down.
      for (let b = 0; b < 17; b++) {
        const y0 = TOP + 26 + b * 26;
        for (let x = 0; x < 480; x++) { const y = Math.round(y0 + ridge(x + b * 90, 80, 33, 12) * 6 + x * 0.03), n = b < 7 ? 2 : 1; if (grain(x >> 2, b, 51) > 0.16) p.rect(x, y, 1, n, b < 5 ? 'coal' : 'black'); }
      }
      for (let i = 0; i < 130; i++) {
        const x = Math.floor(grain(i, 1, 52) * 470), y = TOP + 14 + Math.floor(grain(i, 2, 52) ** 1.2 * 420), w = 3 + Math.floor(grain(i, 3, 52) * 9), h = 2 + Math.floor(grain(i, 4, 52) * 4), hi = y < TOP + 170;
        p.slab(x, y, w, h, hi ? 'coal' : 'black').rect(x + 1, y, w - 2, 1, hi ? 'navy' : 'coal');
      }
      for (let i = 0; i < 26; i++) { let x = Math.floor(grain(i, 1, 53) * 480), y = surface(x) + 4; for (let k = 0; k < 9 + grain(i, 2, 53) * 16; k++) { p.px(x, y, 'moss0'); y++; if (grain(i, k, 54) > 0.6) x += grain(i, 5, 54) > 0.5 ? 1 : -1; } }
      // Lift shaft, then the ladder shaft behind it.
      p.rect(84, 190, 26, FLOOR - 226, 'ink').rect(83, 190, 1, FLOOR - 226, 'coal').rect(110, 190, 1, FLOOR - 226, 'coal').rect(95, 190, 1, FLOOR - 226, 'black').rect(99, 190, 1, FLOOR - 226, 'black').rect(80, 184, 34, 6, 'coal');
      const depth = (y: number): number => clamp((y - TOP) / (FLOOR - TOP));
      for (let y = TOP - 2; y < FLOOR; y++) {
        const d = depth(y), n = 1 - d;
        p.rect(SHAFT, y, 17, 1, 'ink').px(SHAFT - 1, y, d < 0.5 ? 'slate' : 'coal').px(SHAFT + 17, y, d < 0.35 ? 'slate' : 'coal');
        // Daylight gives out a little way down.
        if (d < 0.5) p.dither(SHAFT, y, 17, 1, d < 0.1 ? 'steel' : 'slate', Math.round(15 * (1 - d * 2)));
        const c: ColorName = n > 0.85 ? 'mist' : n > 0.66 ? 'haze' : n > 0.4 ? 'steel' : n > 0.18 ? 'slate' : 'navy';
        p.px(SHAFT + 5, y, c).px(SHAFT + 11, y, c); if (y % 4 === 0) p.rect(SHAFT + 5, y, 7, 1, c);
      }
      for (const [y, m] of [[TOP + 100, '20'], [TOP + 200, '45'], [TOP + 300, '70']] as const) { p.rect(SHAFT - 8, y + 9, 7, 1, 'steel'); p.text(SHAFT - 4, y, m, 'haze', { align: 'right' }); }
      // Curb and lid of the hatch.
      p.rect(SHAFT - 6, TOP - 5, 6, 9, 'iron1').rect(SHAFT + 17, TOP - 5, 6, 9, 'iron1').rect(SHAFT - 6, TOP - 5, 6, 1, 'iron3').rect(SHAFT + 17, TOP - 5, 6, 1, 'iron3').rect(SHAFT - 10, TOP - 20, 3, 16, 'iron2').rect(SHAFT - 10, TOP - 20, 1, 16, 'iron3').rect(SHAFT - 7, TOP - 14, 2, 1, 'iron2');
    });
    const sky = (bands: [number, ColorName][], far: ColorName, near: ColorName, town: ColorName) => p.bake(480, 230, () => {
      bands.forEach(([y, c], i) => { p.rect(0, y, 480, 230 - y, c); if (i) p.dither(0, y - 8, 480, 4, c, 4).dither(0, y - 4, 480, 4, c, 9); });
      for (let x = 0; x < 480; x++) p.rect(x, Math.round(122 + ridge(x, 47, 21, 8) * 10), 1, 110, far);
      // The town. Not a window lit.
      for (let x = 250; x < 420;) { const w = 4 + Math.floor(grain(x, 1, 60) * 8), h = 3 + Math.floor(grain(x, 2, 60) * 9 * (1 - Math.abs(x - 335) / 120)); p.rect(x, 141 - h, w, h + 10, town); x += w + (grain(x, 3, 60) > 0.7 ? 3 : 0); }
      p.rect(322, 122, 4, 20, town).rect(323, 116, 2, 6, town);
      for (let x = 0; x < 480; x++) p.rect(x, Math.round(142 + ridge(x + 130, 58, 25, 9) * 6), 1, 90, near);
      for (const [px, py, h] of [[420, 92, 66], [374, 116, 36], [345, 126, 20]]) { p.line(px - h / 9, py + h, px, py, near).line(px + h / 9, py + h, px, py, near).rect(px - h / 7, py + h * 0.14, (h / 7) * 2, 1, near).rect(px - h / 10, py + h * 0.3, h / 5, 1, near); }
      for (let i = 0; i <= 46; i++) { const u = i / 46; p.px(374 + 46 * u, 118 - 24 * u + Math.sin(u * Math.PI) * 9, near); if (i < 30) p.px(345 + i, 128 - (i / 29) * 10 + Math.sin((i / 29) * Math.PI) * 5, near); if (u < 1) p.px(420 + 60 * u, 94 - 22 * u + Math.sin(u * Math.PI) * 12, near); }
    });
    skies = [
      sky([[0, 'coal'], [40, 'navy'], [84, 'slate'], [112, 'steel']], 'navy', 'coal', 'coal'),
      sky([[0, 'navy'], [34, 'slate'], [66, 'steel'], [92, 'haze'], [114, 'mist']], 'slate', 'navy', 'navy'),
      sky([[0, 'slate'], [28, 'steel'], [56, 'haze'], [84, 'mist'], [106, 'frost'], [120, 'bone']], 'steel', 'slate', 'slate'),
    ];
  };
  const surface = (x: number): number => Math.round(TOP + 2 + (x < 100 ? 0 : ridge(x - 100, 61, 24, 9) * 6 + (x - 100) * 0.05));

  return {
    length: 32, textY: 254,
    lines: [
      { at: 0.7, hold: 3, text: 'You pull the last feed.' },
      { at: 7.6, hold: 3.2, text: 'The drones come down and stay down.' },
      { at: 12.9, hold: 3.4, text: 'The hum stops. You had never heard it stop.' },
      { at: 17, hold: 3.8, text: 'Ninety metres of ladder. It never needed power.' },
      { at: 21.4, hold: 2.8, text: 'It is quiet now.' },
      { at: BLACKOUT.chord + 0.4, hold: 4.4, text: named ? 'Your name is Mara Teale.' : 'You do not know your name yet. There is time.' },
    ],
    draw(p, t, _dt, play, calm) {
      if (!earth) scenery(p);
      const k = beat(t);
      const go = clamp((t - CLIMB) / (TOPPED - CLIMB)), up = go < 0.06 ? go * go * 8.9 : go;
      const feet = FLOOR - (FLOOR - (TOP - 6)) * clamp(up);
      const cam = Math.round(clamp(feet - 150, 0, 372) + (go <= 0 ? 0 : 0));
      p.rect(0, 0, 480, 270, 'ink');
      if (cam < 230) {
        const d = clamp((t - 22) / 5) * 2, i = Math.floor(d), f = d - i;
        p.stamp(skies[Math.min(2, i)], 0, -cam);
        if (f > 0 && i < 2) p.dissolve(Math.max(1 / 16, f), () => { p.stamp(skies[i + 1], 0, -cam); });
        // Two birds, the first thing to move up here.
        if (t > 24.5) for (const b of [0, 1]) { const bx = 500 - (t - 24.5) * (31 + b * 3) - b * 17, by = 58 + b * 9 + Math.sin(t * 1.3 + b) * 4 - cam, w = Math.floor(t * 7 + b * 2) % 4; p.px(bx, by, 'navy').px(bx - 1, by - (w < 2 ? 1 : 0), 'navy').px(bx + 1, by - (w < 2 ? 1 : 0), 'navy').px(bx - 2, by - (w === 0 ? 2 : w === 2 ? -1 : 0), 'navy').px(bx + 2, by - (w === 0 ? 2 : w === 2 ? -1 : 0), 'navy'); }
      }
      p.stamp(earth!, 0, -cam);
      // Zones, each with its own last flicker.
      if (cam > 150) CUT.forEach((r, i) => {
        const s = t - r.off, n = s < 0 ? (k > 0.45 ? 2 : 1) : s < 0.34 && !calm && grain(Math.floor(s * 24), i, 70) > 0.5 ? 1 : 0;
        p.ctx.drawImage(site[n], r.x - 2, r.y - 2, r.w + 4, r.h + 5, r.x - 2, r.y - 2 - cam, r.w + 4, r.h + 5);
      });
      if (cam > 150) ROUNDS.forEach((d, i) => {
        const r = CUT[d.room], floor = r.y + r.h - (r.id === 'core' ? 9 : 0), dies = r.off + 0.12, s = t - dies;
        const swing = Math.sin(Math.min(t, dies) * d.pace * 2 + i * 1.7), x = Math.round(r.x + (d.from + d.to) / 2 + (swing * (d.to - d.from)) / 2);
        // The zone it is in holds it up. Without that it is only a weight.
        const hit = Math.sqrt(d.up / 210), after = s - hit;
        const up = s < 0 ? d.up + Math.round(Math.sin(t * 2.4 + i)) : after < 0 ? d.up - 210 * s * s : Math.max(0, 3 * Math.sin(Math.min(1, after / 0.16) * Math.PI));
        if (after > 0 && !landed.has(i)) { landed.add(i); play('droneLand', { gain: d.big ? 0.4 : 0.24, rate: d.big ? 0.8 : 1, pan: (x - 240) / 300 }); }
        drone(p, x, Math.round(floor - up) - cam, floor - cam, s < 0 ? 'fly' : after < 0 ? 'fall' : 'down', Math.cos(Math.min(t, dies) * d.pace * 2 + i * 1.7), !!d.big);
      });
      if (cam > 150) for (let y = FLOOR - 36; y < FLOOR; y++) { p.px(SHAFT + 5, y - cam, 'slate').px(SHAFT + 11, y - cam, 'slate'); if (y % 4 === 0) p.rect(SHAFT + 5, y - cam, 7, 1, 'slate'); }
      // You
      const out = clamp((t - TOPPED) / 1.5), high = 1 - (feet - TOP) / (FLOOR - TOP);
      if (t > 1.5) climber(p, SHAFT + 8 + Math.round(out * 26), Math.round(feet) - cam + (out > 0 ? Math.min(6, Math.round(out * 16)) : 0), t < CLIMB ? 'stand' : out > 0 ? (out < 1 ? 'walk' : 'stand') : 'climb', t, t < CUT[LOBBY].off + 0.2 ? 2 : high > 0.75 ? 2 : high > 0.35 ? 1 : 0);
      if (t < 0.7) p.dither(0, 0, 480, 270, 'ink', 16 * (1 - t / 0.7));
    },
  };
  /** Seen from the side at this size, a drone is a pale shell with one eye. */
  function drone(p: Paint, x: number, y: number, floor: number, how: 'fly' | 'fall' | 'down', dir: number, big: boolean): void {
    const w = big ? 5 : 3, on = how === 'fly', shell: ColorName = on ? (big ? 'iron3' : 'bone') : how === 'fall' ? 'haze' : 'slate', under: ColorName = on ? (big ? 'iron2' : 'mist') : how === 'fall' ? 'steel' : 'navy';
    if (on) for (let i = 0; i < floor - y; i++) p.dither(x - 1 - i * 0.3, y + i, 3 + i * 0.6, 1, i < 5 ? 'mist' : 'haze', 8);
    p.rect(x - w - 1, y - 6, w * 2 + 3, 6, 'ink').rect(x - w, y - 5, w * 2 + 1, 3, shell).rect(x - w + 1, y - 6, w * 2 - 1, 1, shell).rect(x - w + 1, y - 2, w * 2 - 1, 1, under);
    if (big) p.rect(x - w, y - 7, w * 2 + 1, 2, shell).rect(x - w + 1, y - 4, w * 2 - 1, 1, under);
    p.rect(x + (dir > 0 ? 1 : -2), y - 4, 2, 1, on ? 'cyan' : 'ink');
  }
  function climber(p: Paint, x: number, feet: number, pose: 'stand' | 'walk' | 'climb', t: number, light: number): void {
    const cloth: ColorName = light === 2 ? 'frost' : light === 1 ? 'haze' : 'steel', dim: ColorName = light === 2 ? 'mist' : light === 1 ? 'steel' : 'slate', skin: ColorName = light === 2 ? 'skin2' : light === 1 ? 'skin1' : 'amber0', leg: ColorName = light === 2 ? 'steel' : light === 1 ? 'slate' : 'navy', hair: ColorName = light === 2 ? 'amber0' : 'ink';
    const a = Math.floor(t * 5.2) % 2, y = feet - 13;
    p.rect(x - 1, y, 3, 3, hair).px(x + 1, y + 1, pose === 'climb' ? hair : skin);
    p.rect(x - 2, y + 3, 5, 5, cloth).rect(x + 2, y + 3, 1, 5, dim);
    if (pose === 'climb') {
      p.rect(x - 3, y + (a ? 0 : 3), 1, 4, cloth).px(x - 3, y + (a ? -1 : 2), skin).rect(x + 3, y + (a ? 3 : 0), 1, 4, dim).px(x + 3, y + (a ? 2 : -1), skin);
      p.rect(x - 2, y + 8, 2, a ? 5 : 3, leg).rect(x + 1, y + 8, 2, a ? 3 : 5, leg);
    } else {
      const s = pose === 'walk' ? a : 0;
      p.rect(x - 3, y + 4, 1, 4, dim).px(x - 3, y + 8, skin);
      p.rect(x - 1 - s, y + 8, 2, 5, leg).rect(x + 1 + s, y + 8, 1, 5, leg);
    }
  }
}
