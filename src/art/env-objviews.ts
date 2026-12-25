// How each kind of room object is put together and which frame it shows for its live state.
import type Phaser from 'phaser';
import { DEPTH, type RoomFrame } from '../contracts';
import {
  TILE, type ContainerObj, type DoorObj, type DuctObj, type HideObj, type LaserObj, type LiftObj, type LogObj, type MachineObj, type MaglockObj,
  type ObjState, type PickupObj, type RoomDef, type RoomObject, type SwitchObj, type TerminalObj,
} from '../core/types';
import { Px, hash } from './env-px';
import type { RoomMap } from './env-map';
import { castShadow } from './env-shadow';
import { drawContainer, drawDebris, type Lamp } from './objects';

type Img = Phaser.GameObjects.Image;
export interface Box { x: number; y: number; w: number; h: number }
export interface ObjView { box: Box; update(s: ObjState, f: RoomFrame): void }
/** What a view may use while it is being built. The Px layers become textures afterwards. */
export interface Stage {
  room: RoomDef; map: RoomMap;
  floor: Px; face: Px; shadow: Px;
  /** The room as it would look without secret doors in it. */
  uncut(): Px;
  /** A frame of the shared sheet, placed by its top left corner. */
  add(frame: string, x: number, y: number, depth: number): Img;
  /** A one-off picture with equally sized frames named 0, 1, 2... */
  own(name: string, frames: Px[], x: number, y: number, depth: number): Img;
}

const show = (i: Img, frame: string): void => { if (i.frame.name !== frame) i.setFrame(frame); };
const lampOf = (s: ObjState): Lamp => (!s.powered ? 'off' : s.locked ? 'lock' : 'on');
const loop = (f: RoomFrame, fps: number, n: number): number => Math.floor(f.time * fps) % n;
const boxOf = (i: Img): Box => ({ x: i.x, y: i.y, w: i.width, h: i.height });

export function makeObject(st: Stage, o: RoomObject): ObjView | null {
  switch (o.kind) {
    case 'door': return o.axis === 'h' ? doorAcross(st, o) : doorAlong(st, o);
    case 'lift': return liftDoors(st, o);
    case 'maglock': return maglock(st, o);
    case 'panel': return cabinet(st, o, 'panel/dead', -1, (s, f) => (s.used ? 'panel/spent' : s.powered ? `panel/live${loop(f, 5, 8)}` : 'panel/dead'));
    case 'terminal': return terminal(st, o);
    case 'switch': return control(st, o);
    case 'machine': return machine(st, o);
    case 'bin': return cabinet(st, o, 'bin', -2, () => 'bin');
    case 'hide': return hide(st, o);
    case 'pickup': return pickup(st, o);
    case 'log': return log(st, o);
    case 'duct': return duct(st, o);
    case 'laser': return laser(st, o);
    case 'container': return container(st, o);
    case 'hatch': {
      const i = st.add('hatch/shut', o.x * TILE - 3, o.y * TILE - 5, DEPTH.floorDecor);
      return { box: { x: i.x, y: i.y + 4, w: 22, h: 19 }, update: (s, f) => show(i, s.open > 0.5 || s.used ? `hatch/open${loop(f, 1.5, 2)}` : 'hatch/shut') };
    }
    case 'debris': drawDebris(st.floor, o.x * TILE, o.y * TILE, o.w * TILE, o.h * TILE, o.style, o.x * 31 + o.y); return null;
    case 'exit': return null;
  }
}

/** Something that stands on one tile, rises above it and swaps frames. */
function cabinet(st: Stage, o: { x: number; y: number }, first: string, dx: number, frame: (s: ObjState, f: RoomFrame) => string, wide = 1): ObjView {
  const X = o.x * TILE, base = (o.y + 1) * TILE, i = st.add(first, X + dx, 0, DEPTH.stand + base);
  i.y = base - i.height;
  castShadow(st.shadow, X, o.y * TILE, wide * TILE, TILE);
  return { box: boxOf(i), update: (s, f) => show(i, frame(s, f)) };
}
const terminal = (st: Stage, o: TerminalObj): ObjView =>
  cabinet(st, o, `term/${o.terminal}/-1`, -2, (s, f) => `term/${o.terminal}/${!s.powered ? -1 : s.used ? 9 : loop(f, 3, 4)}`);

function control(st: Stage, o: SwitchObj): ObjView {
  if (o.action === 'crane') return cabinet(st, o, 'crane/off', -2, (s, f) => (s.used ? (s.powered ? 'crane/used' : 'crane/usedOff') : s.powered ? `crane/on${loop(f, 2, 2)}` : 'crane/off'));
  if (o.action === 'reactor') return cabinet(st, o, 'reactor/dead', -7, (s, f) => (s.used ? 'reactor/done' : s.active ? `reactor/ready${loop(f, 3, 2)}` : s.powered ? 'reactor/wait' : 'reactor/dead'));
  if (o.action === 'liftCall') return cabinet(st, o, 'call/dead', 0, (s, f) => (s.used ? `call/called${loop(f, 4, 3)}` : s.active ? `call/ready${loop(f, 3, 3)}` : s.powered ? 'call/idle' : 'call/dead'));
  // Valve wheels spin for a moment when they are opened.
  let was: boolean | null = null, spin = 0;
  return cabinet(st, o, 'valve/shut0', -2, (s, f) => {
    if (was === false && s.used) spin = 1.4;
    was = s.used; spin = Math.max(0, spin - f.dt);
    return `valve/${s.used && spin < 0.5 ? 'open' : 'shut'}${spin > 0 ? Math.floor(spin * 14) % 4 : s.used ? 2 : 0}`;
  });
}

function machine(st: Stage, o: MachineObj): ObjView {
  const n = { centrifuge: 8, conveyor: 32, printer: 6, steam: 8 }[o.style], fps = { centrifuge: 18, conveyor: 14, printer: 7, steam: 9 }[o.style];
  const X = o.x * TILE, base = (o.y + o.h) * TILE, i = st.add(`${o.style}/off`, 0, 0, DEPTH.stand + base), x = X + ((o.w * TILE - i.width) >> 1);
  i.setPosition(x, base - i.height);
  castShadow(st.shadow, X, o.y * TILE, o.w * TILE, o.h * TILE, o.style === 'centrifuge' ? 'round' : 'block');
  const tall = o.style === 'steam' ? 14 : 0;
  return {
    box: { x, y: i.y + tall, w: i.width, h: i.height - tall },
    update(s, f) {
      show(i, s.active ? `${o.style}/run${loop(f, fps, n)}` : s.powered ? `${o.style}/idle` : `${o.style}/off`);
      i.x = x + (s.active && (o.style === 'centrifuge' || o.style === 'steam') && loop(f, 16, 2) ? 1 : 0);
    },
  };
}

function hide(st: Stage, o: HideObj): ObjView {
  const id = st.room.id, X = o.x * TILE, base = (o.y + 1) * TILE, lock = o.style === 'locker';
  const i = st.add(lock ? `locker/${id}/shut` : 'gurney/empty', X - (lock ? 1 : 3), 0, DEPTH.stand + base);
  i.y = base - i.height;
  castShadow(st.shadow, X, o.y * TILE, lock ? 16 : 32, 16, lock ? 'block' : 'light');
  let was: boolean | null = null, move = 0;
  const offset = hash(o.x, o.y, 5) * 3;
  return {
    box: { x: i.x, y: i.y, w: lock ? 18 : i.width, h: i.height },
    update(s, f) {
      if (was !== null && was !== s.occupied) move = 0.36;
      was = s.occupied; move = Math.max(0, move - f.dt);
      const mid = move > 0.28 || move > 0 && move < 0.09, t = (f.time + offset) % 3.1;
      if (lock) show(i, `locker/${id}/${move > 0 ? (mid ? 'ajar' : 'wide') : !s.occupied ? 'shut' : t < 0.14 || t > 1.9 && t < 2.02 ? 'blink' : 'eyes'}`);
      else show(i, `gurney/${move > 0 ? 'lift' : !s.occupied ? 'empty' : t % 1.55 < 0.8 ? 'in' : 'out'}`);
    },
  };
}

function pickup(st: Stage, o: PickupObj): ObjView {
  const X = o.x * TILE, Y = o.y * TILE, i = st.add(`item/${o.item}`, X + 2, Y + 3, DEPTH.contactShadow + 1), k = st.add('spark/0', X, Y, DEPTH.contactShadow + 2);
  st.shadow.oval(X + 3, Y + 10, 12, 5, 'black', 7);
  return {
    box: { x: X, y: Y + 1, w: 16, h: 15 },
    update(s, f) {
      i.setVisible(!s.used);
      const t = f.time * 0.75 + o.x * 0.37, n = Math.floor(t), q = (t - n) * 14;
      k.setVisible(!s.used && q < 5);
      if (q < 5) { show(k, `spark/${[1, 2, 2, 3, 0][Math.floor(q)]}`); k.setPosition(X + Math.floor(hash(n, 1, o.x) * 10), Y + 1 + Math.floor(hash(n, 2, o.y) * 6)); }
    },
  };
}
function log(st: Stage, o: LogObj): ObjView {
  const X = o.x * TILE, Y = o.y * TILE, i = st.add('log/unread', X + 1, Y + 2, DEPTH.contactShadow + 1);
  st.shadow.oval(X + 2, Y + 9, 14, 6, 'black', 7);
  return { box: { x: X, y: Y + 1, w: 16, h: 15 }, update: (s, f) => show(i, s.used ? 'log/read' : f.time % 1.1 < 0.45 ? 'log/blink' : 'log/unread') };
}

function duct(st: Stage, o: DuctObj): ObjView {
  const X = o.x * TILE, Y = o.y * TILE, front = o.face === 's';
  const i = front ? st.add('duct/s4', X - 2, Y - 5, DEPTH.wallDecor) : st.add('duct/e4', X + (o.face === 'w' ? -2 : 6), Y - 1, DEPTH.wallTop + 1).setFlipX(o.face === 'w');
  if (o.face === 'n') i.setOrigin(0.5).setAngle(-90).setPosition(X + 8, Y + 4);
  const k = front ? 's' : 'e';
  return { box: { x: X - 2, y: Y - 5, w: 20, h: 21 }, update: (s, f) => show(i, `duct/${k}${s.active ? loop(f, 22, 4) : o.fanZone === null ? 5 : 4}`) };
}

// ------------------------------------------------------------------ doors

/** The wall runs left-right: two leaves (or one wheel door) in a frame we see face on. */
function doorAcross(st: Stage, o: DoorObj): ObjView {
  const X = o.x * TILE, Y = o.y * TILE, W = o.w * TILE, base = Y + o.h * TILE, z = DEPTH.stand + base - 1, room = st.room.id, manual = o.zone === null, top = base - 36;
  st.add('jamb', X - 5, base - 33, DEPTH.wallDecor); st.add('jamb', X + W, base - 33, DEPTH.wallDecor).setFlipX(true);
  // Under the beam the passage falls into shade.
  st.floor.shade(X, top + 9, W, 4, 1).shade(X, top + 13, W, 4, 1, 8);
  // The middle of the beam sorts with the door, so tall things in front cover it. Its ends lap over the wall top.
  const beamX = X + (W >> 1) - 20, beamName = manual ? 'lintel/plain' : 'lintel/off', beam = st.add(beamName, beamX, top, z + 1).setCrop(4, 0, 32, 9);
  for (const cut of [0, 36]) st.add(beamName, beamX, top, DEPTH.wallTop + 1).setCrop(cut, 0, 4, 9);
  const wedge = st.add('wedgeIn', X + 1, base - 8, z + 2).setVisible(false);
  const box: Box = { x: X - 5, y: top, w: W + 10, h: 36 };
  const y = base - 31;
  if (manual) {
    const l = st.add('wheelDoor/0', X, y, z);
    return { box, update(s) { const d = Math.round(s.open * (W - 4)); show(l, `wheelDoor/${Math.floor(s.open * 11) % 4}`); l.setCrop(0, 0, W - d, 31).setX(X + d); wedge.setVisible(s.occupied); } };
  }
  const a = st.add(`leaf/${room}/off`, X, y, z), b = st.add(`leaf/${room}/off`, X + W - 16, y, z).setFlipX(true);
  const kind = o.code ? 'code' : o.card === 'card2' ? 'card2' : o.card ? 'card1' : null;
  let slot: Img | null = null;
  if (kind) {
    const row = o.y + o.h - 1, right = st.map.isFace(o.x + o.w, row), north = o.keypadSide === 'n';
    slot = north ? st.add(`reader/${kind}/off`, X + W + 3, Y + 1, DEPTH.wallTop + 1) : st.add(`reader/${kind}/off`, right ? X + W + 6 : X - 15, base - 24, DEPTH.wallDecor);
  }
  return {
    box,
    update(s) {
      const lamp = lampOf(s), d = Math.round(s.open * 14);
      show(beam, `lintel/${lamp}`); show(a, `leaf/${room}/${lamp}`); show(b, `leaf/${room}/${lamp}`);
      a.setCrop(d, 0, 16 - d, 31).setX(X - d); b.setCrop(d, 0, 16 - d, 31).setX(X + W - 16 + d);
      if (slot) show(slot, `reader/${kind}/${lamp}`);
      wedge.setVisible(s.occupied);
    },
  };
}

/** The wall runs away from us: a slab seen along its top edge, with its end showing once it slides apart. */
function doorAlong(st: Stage, o: DoorObj): ObjView {
  const X = o.x * TILE, Y = o.y * TILE, W = o.w * TILE, base = Y + 32, cx = X + (W >> 1) - 5, room = st.room.id, manual = o.zone === null;
  // Frame: a dark reveal at both ends of the opening, and a sill along each threshold.
  for (const x of [X, X + W - 3]) st.face.rect(x, Y - 32, 3, 32, 'iron1').vl(x, Y - 32, 32, 'iron3').vl(x + 2, Y - 32, 32, 'iron0').hl(x, Y - 1, 3, 'black').set(x + 1, Y - 26, 'bone').set(x + 1, Y - 8, 'bone');
  for (const x of [X, X + W - 2]) st.floor.vl(x, Y, 32, 'iron3').vl(x + 1, Y, 32, 'iron1');
  st.floor.shade(cx - 1, Y, 12, 32, 1, 8);
  const topName = manual ? 'slabManual' : `slab/${room}/off`, endName = manual ? 'slabManualEnd' : `slabEnd/${room}`;
  const n = st.add(topName, cx, Y - 32, DEPTH.stand + Y + 1), end = st.add(endName, cx, Y, DEPTH.stand + Y), s0 = st.add(topName, cx, Y - 32, DEPTH.stand + base);
  const hub = manual ? [st.add('sideWheel/0', cx + 9, Y - 6, DEPTH.stand + Y + 2), st.add('sideWheel/0', cx - 4, Y - 6, DEPTH.stand + Y + 2).setFlipX(true)] : [];
  const wedge = st.add('wedgeIn', cx - 11, base - 10, DEPTH.stand + base + 1).setVisible(false);
  const kind = o.code ? 'code' : o.card === 'card2' ? 'card2' : o.card ? 'card1' : null, side = (W - 10) >> 1;
  const plates = manual ? [] : [-1, 1].map((d) => {
    const r = kind && side >= 9, w = r ? 9 : 7;
    return { img: st.add(r ? `reader/${kind}/off` : 'lamp/off', d < 0 ? cx - 1 - w : cx + 11, Y - 24, DEPTH.wallDecor), name: r ? `reader/${kind}` : 'lamp' };
  });
  return {
    box: { x: X, y: Y - 32, w: W, h: 64 },
    update(s) {
      const lamp = lampOf(s), north = Math.round(manual ? 61 - s.open * 60 : 32 - s.open * 31), south = Math.round(manual ? 3 : 32 - s.open * 28), gap = 64 - north - south;
      if (!manual) { show(n, `slab/${room}/${lamp}`); show(s0, `slab/${room}/${lamp}`); }
      n.setCrop(0, 0, 10, north); s0.setCrop(0, 64 - south, 10, south);
      end.setVisible(gap > 0).setY(Y - 32 + north).setCrop(0, 0, 10, Math.min(32, gap));
      for (const h of hub) h.setY(Y - 38 + (north >> 1)).setVisible(north > 26).setFrame(`sideWheel/${Math.floor(s.open * 11) % 4}`);
      for (const p of plates) show(p.img, `${p.name}/${lamp}`);
      wedge.setVisible(s.occupied);
    },
  };
}

function liftDoors(st: Stage, o: LiftObj): ObjView {
  const X = o.x * TILE, Y = o.y * TILE, W = o.w * TILE, base = Y + o.h * TILE, z = DEPTH.stand + base - 1;
  st.add('lift/cabin', X, base - 48, DEPTH.floorDecor);
  st.add('lift/post', X - 8, base - 48, DEPTH.wallTop + 1); st.add('lift/post', X + W - 1, base - 48, DEPTH.wallTop + 1);
  const a = st.add('lift/leaf/0', X, base - 36, z), b = st.add('lift/leaf/0', X + W - 32, base - 36, z).setFlipX(true);
  const head = st.add('lift/head/dead', X - 8, base - 54, DEPTH.wallTop + 2);
  return {
    box: { x: X - 8, y: base - 54, w: W + 16, h: 54 },
    update(s, f) {
      const d = Math.round(s.open * 29);
      a.setCrop(d, 0, 32 - d, 36).setX(X - d); b.setCrop(d, 0, 32 - d, 36).setX(X + W - 32 + d);
      show(a, `lift/leaf/${+s.powered}`); show(b, `lift/leaf/${+s.powered}`);
      show(head, s.open > 0 ? 'lift/head/here' : s.used ? `lift/head/call${loop(f, 4, 3)}` : s.powered ? `lift/head/idle${loop(f, 2, 3)}` : 'lift/head/dead');
    },
  };
}

/** A stretch of ordinary wall with a hairline seam. It swings on its left edge. */
function maglock(st: Stage, o: MaglockObj): ObjView {
  const X = o.x * TILE, Y = o.y * TILE, W = o.w * TILE, H = o.h * TILE, whole = st.uncut(), wall = whole.crop(X, Y, W, H);
  if (o.axis === 'h') {
    // Closed, it also covers the wall edges and the floor shade that would give the opening away.
    const M = 2, foot = st.own(`${o.id}-foot`, [whole.crop(X, Y + H, W, 10)], X, Y + H, DEPTH.floorDecor);
    for (let y = 17; y < H - 3; y++) if (y % 9 < 6) wall.shadeAt(0, y, 2).shadeAt(W - 1, y, 2);
    const frames = Array.from({ length: 9 }, (_, n) => {
      const a = (n / 8) * 1.45, w = Math.max(5, Math.round(W * Math.cos(a))), p = new Px(W + M * 2, H + 14);
      if (!n) return p.blit(whole.crop(X - M, Y, W + M * 2, H), 0, 0).blit(wall, M, 0);
      for (let i = 0; i < w; i++) { const u = Math.floor((i / w) * W), drop = Math.round((i / w) * Math.sin(a) * 12); for (let y = H - 36; y < H; y++) p.set(M + i, y + drop, wall.get(u, y)); p.shade(M + i, 0, 1, H + 14, 1, i > w - 3 ? 16 : 4); }
      return p;
    });
    const i = st.own(o.id, frames, X - M, Y, DEPTH.wallTop + 1), glow = Array.from({ length: 5 }, (_, k) => st.add('dot/amber', X + 3 + k * 6, Y + H - 1, DEPTH.wallTop + 2).setScale(3 + (k % 3), 1));
    return {
      box: { x: X, y: Y + H - 32, w: W, h: 32 },
      update(s, f) {
        show(i, String(Math.round(s.open * 8)));
        i.setDepth(s.open > 0.02 ? DEPTH.stand + Y + H - 16 : DEPTH.wallTop + 1);
        // The office lamp shows under the wall only while the hall is dark.
        foot.setVisible(s.open < 0.05);
        const seep = s.open < 0.05 && o.zones.every((q) => !f.zones[q]);
        for (const g of glow) g.setVisible(seep);
      },
    };
  }
  const i = st.own(o.id, [wall.hl(0, H - 1, W, 'coal')], X, Y, DEPTH.wallTop + 1);
  return { box: { x: X, y: Y, w: W, h: H }, update(s) { const h = Math.round(H - s.open * (H - 5)); i.setCrop(0, H - h, W, h).setY(Y - (H - h)); } };
}

// ------------------------------------------------------------------ large and dangerous things

function container(st: Stage, o: ContainerObj): ObjView {
  const X = o.x * TILE, Y = o.y * TILE, W = o.w * TILE, H = o.h * TILE, px = drawContainer(W, H);
  const y = Y + H - px.h - 1, i = st.own(o.id, [px], X - 2, y, DEPTH.stand + Y + H);
  const under = new Px(W + 6, H + 4); under.dither(0, 0, W + 4, H + 2, 'black', 11).dither(4, 2, W + 2, H + 2, 'black', 6);
  const far = new Px(W + 6, H + 4); far.oval(8, 5, W - 10, H - 6, 'black', 5);
  const shade = st.own(`${o.id}-shade`, [under, far], X, Y + 1, DEPTH.contactShadow);
  return {
    box: { x: X - 2, y: Y + H - 66, w: W + 4, h: 66 },
    update(s, f) {
      const up = s.open <= 0 ? 0 : s.open * s.open * 380 + s.open * 14;
      i.setY(Math.round(y - up)).setX(X - 2 + (s.open > 0 && s.open < 1 ? Math.round(Math.sin(f.time * 2.2) * 2 * (1 - s.open)) : 0));
      i.setDepth(s.open > 0.01 ? DEPTH.over : DEPTH.stand + Y + H).setVisible(s.open < 0.995);
      show(shade, s.open > 0.45 ? '1' : '0');
    },
  };
}

function laser(st: Stage, o: LaserObj): ObjView {
  const X = o.x * TILE, Y = o.y * TILE, W = o.w * TILE, H = o.h * TILE, runs = o.axis === 'v', eyes: Img[] = [], posts: Img[] = [];
  const beams = [0, 1].map((f) => {
    const p = new Px(W, H + 24);
    const ray = (x0: number, y0: number, x1: number, y1: number, strong: boolean): void => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) if (strong || (i + f * 2) % 4 < 3) p.set(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), strong ? ((i >> 3) + f) % 5 ? 'red3' : 'red2' : 'red2');
    };
    if (runs) for (let k = 0; k < o.w; k++) {
      const x = k * 16 + 8; ray(x, 5, x, H + 9, true);
      if (k + 1 < o.w) { ray(x, 11, x + 16, H + 16, false); ray(x + 16, 11, x, H + 16, false); }
    } else for (let k = 0; k < o.h; k++) { const y = k * 16 + 18; ray(3, y, W - 4, y, true); ray(3, y + 7, W - 4, y + 7, false); }
    return p;
  });
  const net = st.own(o.id, beams, X, Y - 20 + (runs ? 0 : 4), DEPTH.stand + Y + H - 1);
  if (runs) for (let k = 0; k < o.w; k++) { eyes.push(st.add('laserEye/off', X + k * 16 + 6, Y - 17, DEPTH.wallDecor)); posts.push(st.add('laser/off', X + k * 16 + 5, Y + H - 15, DEPTH.stand + Y + H)); }
  else for (let k = 0; k < o.h; k++) for (const x of [X, X + W - 7]) posts.push(st.add('laser/off', x, Y + k * 16 - 2, DEPTH.stand + Y + (k + 1) * 16));
  return {
    box: { x: X, y: Y - 16, w: W, h: H + 16 },
    update(s, f) {
      const on = s.active, k = loop(f, 12, 2), dip = on && hash(Math.floor(f.time * 24), 3, o.x) < 0.05;
      net.setVisible(on && !dip); show(net, String(k));
      for (const e of eyes) show(e, `laserEye/${on ? k : 'off'}`);
      for (const p of posts) show(p, `laser/${on ? k : 'off'}`);
    },
  };
}
