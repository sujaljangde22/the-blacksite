// The two ending scenes, painted in code. Scenery is laid down once; only light, weather and people are redrawn.
import type { SfxId } from '../contracts';
import type { ColorName } from '../art/palette';
import { clamp, ease, easeInOut, PULSE } from './kit';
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
interface Lamp { x: number; y: number; h: number; warm: ColorName; joins: number; late: number; seed: number }
/** The power line from the hill down to the town: pylon tops, near to far. */
const PYLONS = [[446, 96, 74], [402, 128, 42], [373, 143, 25], [352, 151, 15]] as const;
const COLD: ColorName[] = ['slate', 'steel', 'haze', 'mist', 'frost', 'white'];

/** Point along the wire, 0 at the top of the picture and 1 in the town. */
function wire(u: number): [number, number] {
  const pts: [number, number][] = [[486, 70], ...PYLONS.map(([x, y]): [number, number] => [x, y + 2]), [334, 160]];
  const k = clamp(u, 0, 0.9999) * (pts.length - 1), i = Math.floor(k), f = k - i;
  const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
  return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * Math.abs(x1 - x0) * 0.22];
}

export function surfaceScene(): Reel {
  let back: HTMLCanvasElement | null = null, front: HTMLCanvasElement | null = null, leaf: HTMLCanvasElement | null = null;
  const lamps: Lamp[] = [];
  const START = 10.4, SPREAD = 5.2;
  let opened = false, passed = false;

  const scenery = (p: Paint): void => {
    back = p.bake(480, 270, () => {
      // Sky in four flat bands with worn joins.
      const bands: [number, ColorName][] = [[0, 'ink'], [38, 'black'], [76, 'coal'], [104, 'navy']];
      bands.forEach(([y, c], i) => { p.rect(0, y, 480, 200, c); if (i) { p.dither(0, y - 6, 480, 3, c, 4).dither(0, y - 3, 480, 3, c, 9); } });
      for (let i = 0; i < 150; i++) {
        const x = Math.floor(grain(i, 1, 1) * 480), y = Math.floor(grain(i, 2, 1) ** 1.4 * 100), b = grain(i, 3, 1);
        p.px(x, y, b > 0.93 ? 'frost' : b > 0.7 ? 'mist' : b > 0.35 ? 'haze' : 'steel');
      }
      // Far range, then the nearer one with a lit shoulder.
      for (let x = 0; x < 480; x++) {
        const y1 = Math.round(112 + ridge(x, 41, 19, 7) * 13), y2 = Math.round(130 + ridge(x + 200, 63, 27, 11) * 11);
        p.rect(x, y1, 1, 90, 'coal').px(x, y1, 'slate');
        p.rect(x, y2, 1, 90, 'black'); if (grain(x, 1, 9) > 0.4) p.px(x, y2, 'navy');
      }
      // Valley floor, fields and the two roads.
      p.rect(0, 150, 480, 60, 'ink');
      for (let i = 0; i < 40; i++) p.rect(130 + Math.floor(grain(i, 4, 3) * 330), 152 + Math.floor(grain(i, 5, 3) * 34), 6 + Math.floor(grain(i, 6, 3) * 26), 1, 'black');
      p.rect(0, 188, 480, 9, 'black').dither(0, 188, 480, 9, 'navy', 3); // river
      // Town: three streets deep, thickest in the middle.
      for (let row = 0; row < 3; row++) {
        const base = 163 + row * 10;
        for (let x = 168 + row * 6; x < 442 - row * 14;) {
          const mid = 1 - Math.abs(x - 306) / 150, w = 5 + Math.floor(grain(x, row, 5) * 9);
          const h = 3 + Math.floor(grain(x, row, 6) * (4 + 13 * Math.max(0, mid)));
          p.rect(x, base - h, w, h + 3, row === 0 ? 'coal' : row === 1 ? 'black' : 'ink');
          if (grain(x, row, 7) > 0.6) p.rect(x + 1, base - h - 1, w - 2, 1, row === 0 ? 'coal' : 'black');
          for (let wy = base - h + 2; wy < base - 1; wy += 3) for (let wx = x + 1; wx < x + w - 1; wx += 2) {
            if (grain(wx, wy, 8) > 0.42 + 0.2 * (1 - mid)) continue;
            lamps.push({ x: wx, y: wy, h: grain(wx, wy, 9) > 0.8 ? 2 : 1, warm: grain(wx, wy, 10) > 0.35 ? 'amber3' : grain(wx, wy, 11) > 0.5 ? 'amber2' : 'bone', joins: 0, late: 0, seed: wx * 7 + wy });
          }
          x += w + (grain(x, row, 12) > 0.75 ? 4 : 0);
        }
      }
      // Church and water tower, so it is a place and not just a grid.
      p.rect(281, 140, 7, 26, 'black').rect(282, 136, 5, 4, 'black').rect(283, 131, 3, 5, 'black').rect(284, 126, 1, 5, 'black');
      p.rect(372, 148, 11, 7, 'black').rect(373, 147, 9, 1, 'black').rect(374, 155, 1, 10, 'black').rect(380, 155, 1, 10, 'black').rect(377, 155, 1, 10, 'black');
      // Street lamps along the road out, and a few farms.
      for (let i = 0; i < 26; i++) lamps.push({ x: 178 - i * 6 + Math.floor(grain(i, 1, 14) * 2), y: 172 + Math.round(Math.sin(i / 5) * 5), h: 1, warm: 'amber2', joins: 0, late: 0, seed: i });
      for (let i = 0; i < 17; i++) lamps.push({ x: Math.floor(60 + grain(i, 1, 15) * 380), y: 146 + Math.floor(grain(i, 2, 15) * 9), h: 1, warm: 'amber3', joins: 0, late: 0, seed: i * 3 });
      // The change spreads from the foot of the power line.
      for (const l of lamps) { const d = Math.hypot(l.x - 334, (l.y - 160) * 3); l.joins = START + 1.3 + (d / 270) * SPREAD + grain(l.x, l.y, 16) * 0.9; l.late = d / 900; }
      // Pylons
      for (const [x, y, h] of PYLONS) {
        const s = h / 74, w = Math.max(2, Math.round(11 * s)), c: ColorName = 'ink';
        p.line(x - w / 2, y + h, x, y, c).line(x + w / 2, y + h, x, y, c);
        if (h > 20) for (let k = 1; k < 6; k++) { const yy = y + (h * k) / 6, ww = (w / 2) * (k / 6); p.line(x - ww, yy, x + ww, yy + h / 9, c); }
        p.rect(x - w * 0.8, y + h * 0.1, w * 1.6, 1, c).rect(x - w * 0.6, y + h * 0.24, w * 1.2, 1, c);
        if (h > 40) p.rect(x, y, 1, h * 0.3, c);
      }
      for (let u = 0; u < 1; u += 0.0025) { const [x, y] = wire(u); p.px(x, y, 'ink').px(x, y + 5 * (1 - u), 'ink'); }
    });
    front = p.bake(480, 270, () => {
      // The hill we stand on. Two darker slopes frame the valley.
      for (let x = 0; x < 480; x++) {
        const l = Math.round(150 + (x / 150) ** 1.8 * 60 + ridge(x, 23, 9, 5) * 3), r = Math.round(268 - Math.max(0, x - 330) * 0.62 + ridge(x, 29, 13, 4) * 3);
        if (x < 190) p.rect(x, l, 1, 270 - l, 'ink');
        if (x > 330) p.rect(x, Math.max(158, r), 1, 270, 'ink');
      }
      for (let x = 0; x < 480; x++) {
        const y = Math.round(214 + ridge(x, 70, 31, 11) * 5 + Math.abs(x - 232) * 0.02);
        p.rect(x, y, 1, 270 - y, 'ink');
        const n = Math.floor(grain(x, 1, 20) * 6);
        p.rect(x, y - n, 1, n, 'ink');
      }
    });
    // Inside face of a lift door.
    leaf = p.bake(242, 270, () => {
      p.rect(0, 0, 242, 270, 'iron1').rect(0, 0, 242, 60, 'iron2').dither(0, 60, 242, 5, 'iron2', 10).dither(0, 65, 242, 6, 'iron2', 5);
      p.dither(0, 196, 242, 74, 'iron0', 8).rect(0, 238, 242, 32, 'iron0');
      for (const y of [22, 120]) { p.rect(18, y, 206, 92, 'iron0').rect(19, y + 1, 204, 90, y < 60 ? 'iron2' : 'iron1').rect(19, y + 91, 204, 1, 'iron2').dither(19, y + 60, 204, 30, 'iron0', 4); }
      for (let i = 0; i < 26; i++) p.rect(8 + Math.floor(grain(i, 1, 22) * 220), Math.floor(grain(i, 2, 22) * 262), 1, 2 + Math.floor(grain(i, 3, 22) * 7), grain(i, 4, 22) > 0.5 ? 'iron0' : 'iron2');
      p.rect(0, 0, 4, 270, 'ink').rect(4, 0, 1, 270, 'iron3');
    });
  };

  return {
    length: 24.5, textY: 254,
    lines: [
      { at: 3.2, hold: 3.2, text: 'The lift opens on cold air and wet grass.' },
      { at: 7, hold: 3.2, text: 'Across the valley, a town is still awake.' },
      { at: 11.4, hold: 3.6, text: 'Its lights flicker. Then they find a rhythm.' },
      { at: 15.8, hold: 3.4, text: 'Slow. About one every four seconds.' },
      { at: 20.4, hold: 3.6, text: 'You did not leave alone.' },
    ],
    draw(p, t, _dt, play, calm) {
      if (!back) scenery(p);
      const k = beat(t);
      p.stamp(back!, 0, 0);
      // A little light over the roofs. It is steady, then it breathes.
      const joined = clamp((t - START - 2) / SPREAD);
      const lift = joined > 0 ? 3 + Math.round(joined * (k * 6 - 3)) : 3;
      p.dither(196, 140, 220, 4, 'navy', lift + 2).dither(228, 134, 156, 6, 'navy', lift).dither(262, 128, 88, 6, 'navy', Math.max(0, lift - 2));
      for (const l of lamps) {
        const since = t - l.joins;
        let c: ColorName;
        if (since < 0) c = grain(Math.floor(t * 0.7), l.seed, 30) > 0.985 ? 'coal' : l.warm;
        else if (since < 0.7 && !calm) c = grain(Math.floor(since * 22), l.seed, 31) > 0.5 ? l.warm : 'coal';
        else c = COLD[Math.min(5, Math.floor(beat(t - l.late) * 5.6))];
        p.rect(l.x, l.y, 1, l.h, c);
        if (l.y > 176 && l.x > 178) p.rect(l.x + (Math.floor(t * 3 + l.seed) % 3 === 0 ? 1 : 0), 189 + (l.seed % 7), 1, 1, since < 0.7 ? 'amber1' : COLD[Math.max(0, Math.min(3, Math.floor(beat(t - l.late) * 4) - 1))]);
      }
      // Warning light on the mast by the church.
      const own = Math.floor(t * 0.9) % 2 === 0;
      p.px(284, 125, joined > 0.5 ? (k > 0.5 ? 'white' : 'slate') : own ? 'red2' : 'red1');
      // One car on the valley road, until its lights go out.
      const car = 30 + t * 9;
      if (t < START + 3.4) p.rect(car, 184, 2, 1, 'white').rect(car - 3, 184, 1, 1, 'red2').dither(car + 2, 184, 9, 1, 'amber3', 7);
      // Something comes down the wire.
      const run = (t - START) / 1.5;
      if (run > 0 && run < 1.15) for (let i = 0; i < 9; i++) { const u = run - i * 0.012; if (u > 0 && u < 1) { const [x, y] = wire(u); p.rect(x, y, run < 0.35 ? 2 : 1, 1, i < 2 ? 'white' : i < 5 ? 'frost' : 'haze'); } }
      if (run > 0 && !passed) { passed = true; play('feedOn', { gain: 0.35, rate: 0.6, pan: 0.5 }); }
      // Ground mist, sliding in strips.
      for (let i = 0; i < 6; i++) { const w = 90 + i * 24, x = ((i * 97 + t * (3 + i)) % (480 + w)) - w; p.dither(x, 178 + i * 4, w, 2, 'slate', 5).dither(x + 14, 177 + i * 4, w - 40, 1, 'slate', 3); }
      p.stamp(front!, 0, 0);
      grass(p, t, k);
      person(p, t, k);
      // Doors, seen from inside.
      const open = easeInOut((t - 0.7) / 2.1), off = Math.round(open * 244);
      if (!opened && t > 0.7) { opened = true; play('door', { rate: 0.6 }); }
      if (open < 1) { p.stamp(leaf!, 240 + off, 0); p.ctx.save(); p.ctx.translate(240 - off, 0); p.ctx.scale(-1, 1); p.ctx.drawImage(leaf!, 0, 0); p.ctx.restore(); if (off > 0) p.rect(239 - off, 0, 1, 270, 'bone').rect(240 + off, 0, 1, 270, 'bone'); }
      if (t < 0.5) p.dither(0, 0, 480, 270, 'ink', 16 * (1 - t / 0.5));
    },
  };

  /** Grass in the light from the open lift behind us: a dark bed, then separate tufts, brighter towards the middle. */
  function grass(p: Paint, t: number, k: number): void {
    const bright = 0.62 + 0.38 * k;
    for (let y = 218; y < 246; y += 2) {
      const half = 30 + (y - 216) * 3;
      p.dither(232 - half, y, half * 2, 2, 'moss0', 5 * bright).dither(232 - half * 0.7, y, half * 1.4, 2, 'moss0', 9 * bright);
    }
    for (let row = 0; row < 9; row++) for (let i = 0; i < 60; i++) {
      const y = 219 + row * 3, x = Math.round(232 + (i - 30) * 4 + grain(i, row, 41) * 4), half = 34 + (y - 216) * 3.2;
      const lit = (1 - Math.abs(x - 232) / half) * bright;
      if (lit <= 0.05 || grain(i, row, 42) > lit + 0.25) continue;
      const h = 2 + Math.floor(grain(i, row, 43) * 3), lean = Math.sin(t * 1.1 + x * 0.05 + row) > 0.55 ? 1 : 0;
      p.rect(x, y - h, 1, h, lit > 0.55 ? 'moss1' : 'moss0').px(x + lean, y - h - 1, lit > 0.72 ? 'moss2' : 'moss1').rect(x + 1, y - h + 1, 1, h - 1, 'moss0');
    }
  }
  /** You, from behind, in ward cotton. The band on your wrist keeps the same time as the lights. */
  function person(p: Paint, t: number, k: number): void {
    if (t < 3) return;
    const walk = clamp((t - 3) / 3.2), y = Math.round(276 - ease(walk) * 44), step = walk < 1 ? Math.floor(t * 5) % 4 : 0;
    const x = 232, breathe = walk >= 1 && t % 4 > 2 ? 1 : 0;
    // Long shadow thrown ahead of you.
    for (let i = 0; i < 20; i++) p.rect(x - 4 + i * 0.12, y - 1 - i * 0.9, 9 - i * 0.25, 1, 'ink');
    const a = step === 1 ? 1 : 0, b = step === 3 ? 1 : 0;
    p.rect(x - 3, y - 9 - a, 3, 9, 'steel').rect(x + 1, y - 9 - b, 3, 9, 'steel').rect(x - 3, y - 9 - a, 1, 9, 'haze').rect(x + 3, y - 9 - b, 1, 9, 'slate').rect(x - 3, y - 1 - a, 3, 1, 'skin1').rect(x + 1, y - 1 - b, 3, 1, 'skin1');
    const ty = y - 22 + breathe * 0;
    p.rect(x - 4, ty, 9, 13, 'mist').rect(x - 4, ty, 9, 2, 'frost').rect(x - 1, ty + 3, 1, 10, 'haze').rect(x + 4, ty + 1, 1, 12, 'haze').rect(x - 3, ty + 12, 8, 1, 'haze').rect(x - 2, ty + 5, 1, 2, 'steel').rect(x + 1, ty + 8, 1, 3, 'haze');
    p.rect(x - 6, ty + 1, 2, 11 - breathe, 'mist').rect(x + 5, ty + 1, 2, 11 - breathe, 'haze').rect(x - 6, ty + 12 - breathe, 2, 2, 'skin2').rect(x + 5, ty + 12 - breathe, 2, 2, 'skin1');
    p.rect(x - 6, ty + 11 - breathe, 2, 1, k > 0.6 ? 'white' : k > 0.3 ? 'haze' : 'slate');
    p.rect(x - 1, ty - 2, 3, 2, 'skin1').rect(x - 3, ty - 9, 7, 7, 'amber0').rect(x - 2, ty - 10, 5, 1, 'amber0').rect(x - 3, ty - 8, 1, 4, 'amber1').rect(x - 1, ty - 9, 3, 1, 'amber1').rect(x - 2, ty - 2, 5, 1, 'amber0');
  }
}

// ------------------------------------------------------------------ blackout
type RoomKind = 'ward' | 'test' | 'bay' | 'cold' | 'check' | 'control' | 'pump' | 'lobby' | 'core';
/** The site cut open from the side, in the order its zones go out. */
const CUT: { id: RoomKind; x: number; y: number; w: number; h: number }[] = [
  { id: 'ward', x: 108, y: 476, w: 76, h: 40 }, { id: 'test', x: 188, y: 476, w: 62, h: 40 }, { id: 'bay', x: 262, y: 466, w: 78, h: 50 }, { id: 'cold', x: 344, y: 476, w: 44, h: 40 },
  { id: 'check', x: 170, y: 424, w: 66, h: 34 }, { id: 'control', x: 240, y: 424, w: 80, h: 34 }, { id: 'pump', x: 400, y: 462, w: 58, h: 54 }, { id: 'lobby', x: 44, y: 536, w: 74, h: 36 }, { id: 'core', x: 344, y: 526, w: 114, h: 66 },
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
  const START = 3, STEP = 0.62, CLIMB = 12.4, TOPPED = 21.2;
  let site: HTMLCanvasElement[] = [], earth: HTMLCanvasElement | null = null, skies: HTMLCanvasElement[] = [];
  const offAt = (i: number): number => (i === CUT.length - 1 ? START + 8 * STEP + 0.7 : START + i * STEP);
  let gone = -1, rung = 0;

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
    length: 26.5, textY: 254,
    lines: [
      { at: 0.8, hold: 3.4, text: 'You pull the last feed.' },
      { at: 9.6, hold: 3.2, text: 'The hum stops. You had never heard it stop.' },
      { at: 13.6, hold: 3.8, text: 'Ninety metres. It needs no power and it never has.' },
      { at: 18.4, hold: 2.8, text: 'It is quiet now.' },
      { at: 22.4, hold: 3.6, text: named ? 'Your name is Mara Teale.' : 'You do not know your name yet. There is time.' },
    ],
    draw(p, t, _dt, play, calm) {
      if (!earth) scenery(p);
      const k = beat(t);
      const go = clamp((t - CLIMB) / (TOPPED - CLIMB)), up = go < 0.06 ? go * go * 8.9 : go;
      const feet = FLOOR - (FLOOR - (TOP - 6)) * clamp(up);
      const cam = Math.round(clamp(feet - 150, 0, 372) + (go <= 0 ? 0 : 0));
      p.rect(0, 0, 480, 270, 'ink');
      if (cam < 230) {
        const d = clamp((t - 19.5) / 5) * 2, i = Math.floor(d), f = d - i;
        p.stamp(skies[Math.min(2, i)], 0, -cam);
        if (f > 0 && i < 2) p.dissolve(Math.max(1 / 16, f), () => { p.stamp(skies[i + 1], 0, -cam); });
        // Two birds, the first thing to move up here.
        if (t > 20.4) for (const b of [0, 1]) { const bx = 500 - (t - 20.4) * (31 + b * 3) - b * 17, by = 58 + b * 9 + Math.sin(t * 1.3 + b) * 4 - cam, w = Math.floor(t * 7 + b * 2) % 4; p.px(bx, by, 'navy').px(bx - 1, by - (w < 2 ? 1 : 0), 'navy').px(bx + 1, by - (w < 2 ? 1 : 0), 'navy').px(bx - 2, by - (w === 0 ? 2 : w === 2 ? -1 : 0), 'navy').px(bx + 2, by - (w === 0 ? 2 : w === 2 ? -1 : 0), 'navy'); }
      }
      p.stamp(earth!, 0, -cam);
      // Zones, each with its own last flicker.
      if (cam > 150) CUT.forEach((r, i) => {
        const s = t - offAt(i);
        let n = k > 0.45 ? 2 : 1;
        if (s > 0) { n = s < 0.34 ? (calm ? 1 : grain(Math.floor(s * 24), i, 70) > 0.5 ? 1 : 0) : 0; if (i > gone) { gone = i; play(i === CUT.length - 1 ? 'blackout' : 'zoneDown', { gain: 0.75 - i * 0.03, rate: 1 - i * 0.05, pan: (r.x + r.w / 2 - 240) / 300 }); } }
        p.ctx.drawImage(site[n], r.x - 2, r.y - 2, r.w + 4, r.h + 5, r.x - 2, r.y - 2 - cam, r.w + 4, r.h + 5);
      });
      if (cam > 150) for (let y = FLOOR - 36; y < FLOOR; y++) { p.px(SHAFT + 5, y - cam, 'slate').px(SHAFT + 11, y - cam, 'slate'); if (y % 4 === 0) p.rect(SHAFT + 5, y - cam, 7, 1, 'slate'); }
      // You
      const out = clamp((t - TOPPED) / 1.5), high = 1 - (feet - TOP) / (FLOOR - TOP);
      if (t > 1.5) climber(p, SHAFT + 8 + Math.round(out * 26), Math.round(feet) - cam + (out > 0 ? Math.min(6, Math.round(out * 16)) : 0), t < CLIMB ? 'stand' : out > 0 ? (out < 1 ? 'walk' : 'stand') : 'climb', t, t < START + 7 * STEP + 0.3 ? 2 : high > 0.75 ? 2 : high > 0.35 ? 1 : 0);
      if (t > CLIMB && go < 1) { const n = Math.floor((t - CLIMB) * 2.6); if (n > rung) { rung = n; play('stepGrate', { gain: 0.14, rate: 0.9 + (n % 2) * 0.08 }); } }
      if (t < 0.7) p.dither(0, 0, 480, 270, 'ink', 16 * (1 - t / 0.7));
    },
  };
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
