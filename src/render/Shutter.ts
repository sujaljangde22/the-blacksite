// The blast door that closes over the whole picture between rooms. It lives in a small scene of its own, above
// every other scene, and outlives the room that closed it, so the next room can load behind it.
import Phaser from 'phaser';
import { PALETTE, type ColorName } from '../art/palette';
import { VIEW_H, VIEW_W } from '../core/types';

const KEY = 'fx-shutter';
const MID = VIEW_H / 2;
/** Height of the interlocking steps in the seam. */
const TOOTH = 18;
const PITCH = 96;

/** How far the upper door reaches past the middle at column x: a run of flat-topped teeth with slanted flanks. */
const seam = (x: number): number => {
  const u = (((x - VIEW_W / 2 + PITCH / 4) % PITCH) + PITCH) % PITCH;
  const up = Math.min(TOOTH, Math.max(0, Math.min(u, PITCH / 2 + TOOTH - u)));
  return Math.floor(up) - TOOTH / 2;
};

class Plate {
  readonly cv = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  constructor(readonly w: number, readonly h: number) { this.cv.width = w; this.cv.height = h; this.g = this.cv.getContext('2d')!; }
  box(c: ColorName, x: number, y: number, w: number, h: number): void { this.g.fillStyle = `#${PALETTE[c].toString(16).padStart(6, '0')}`; this.g.fillRect(x, y, w, h); }
  cut(x: number, y: number, w: number, h: number): void { this.g.clearRect(x, y, w, h); }
}

/** One door leaf, 480 wide. `top` hangs from above; the other one is drawn standing on the floor. */
function leaf(top: boolean): HTMLCanvasElement {
  const h = MID + TOOTH, p = new Plate(VIEW_W, h);
  // y measured from the seam side: d = distance from the leading edge towards the frame.
  const row = (c: ColorName, x: number, d: number, w: number, tall: number): void => p.box(c, x, top ? h - d - tall : d, w, tall);
  p.box('iron0', 0, 0, VIEW_W, h);
  // Three heavy plates per side, each with a pressed frame.
  for (let i = 0; i < 5; i++) {
    const x = i * PITCH, w = PITCH;
    p.box('coal', x, 0, 2, h); p.box('iron1', x + 2, 0, 1, h);
    row('coal', x + 12, 52, w - 24, 62); row('black', x + 12, top ? 113 : 52, w - 24, 1); row('iron1', x + 12, top ? 51 : 114, w - 24, 1);
    for (let k = 0; k < 6; k++) { row('iron0', x + 18, 58 + k * 9, w - 36, 5); row('black', x + 18, top ? 58 + k * 9 : 62 + k * 9, w - 36, 1); row('iron1', x + 18, top ? 62 + k * 9 : 58 + k * 9, w - 36, 1); }
    for (const [bx, d] of [[7, 46], [w - 9, 46], [7, 120], [w - 9, 120]]) { row('ink', x + bx, d, 3, 3); row('iron2', x + bx, d + (top ? 1 : 0), 2, 2); }
  }
  // Leading edge: a thick bright lip that follows the teeth.
  for (let x = 0; x < VIEW_W; x++) {
    const reach = seam(x) + TOOTH / 2; // 0..TOOTH, for the upper leaf
    const open = top ? TOOTH - reach : reach; // empty pixels before the metal starts
    if (open > 0) p.cut(x, top ? h - open : 0, 1, open);
    row('ink', x, open, 1, 1); row(top ? 'iron1' : 'iron3', x, open + 1, 1, 1); row('iron2', x, open + 2, 1, 5);
    row('iron1', x, open + 7, 1, 2); row('black', x, open + 9, 1, 1); row('coal', x, open + 10, 1, 6); row('iron1', x, open + 16, 1, 1);
    if (Math.floor((x + (top ? open : -open)) / 6) % 2 === 0) row('bone', x, open + 11, 1, 4);
  }
  // Lock housing: half on each leaf, so the ring only completes when the door is shut.
  const cx = VIEW_W / 2;
  for (let y = 0; y < 34; y++) for (let x = -34; x <= 34; x++) {
    const d = y + TOOTH / 2, r = Math.hypot(x, y + 0.5);
    const yy = top ? h - 1 - d : d;
    let c: ColorName | null = null;
    if (r < 33) c = 'ink';
    if (r < 32) c = 'iron1';
    if (r < 32 && r > 29.5) c = !top && y < 20 ? 'iron3' : 'iron2';
    if (r < 22) c = 'black';
    if (r < 20) c = 'coal';
    if (r < 27 && r > 24 && Math.abs(Math.atan2(y, x) * 6 / Math.PI % 1 - 0.5) < 0.22) c = 'black';
    // The mark of the facility: a square with its centre blacked out.
    const q = Math.max(Math.abs(x + 0.5), y + 0.5);
    if (q < 11) c = 'bone';
    if (q < 7) c = 'ink';
    if (c) p.box(c, cx + x, yy, 1, 1);
  }
  return p.cv;
}

class ShutterScene extends Phaser.Scene {
  private upper!: Phaser.GameObjects.Image;
  private lower!: Phaser.GameObjects.Image;
  private bits!: Phaser.GameObjects.Graphics;
  private crumbs: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  /** 0 open .. 1 shut */
  private shut = 0;
  private from = 0;
  private to = 0;
  private t = 0;
  private ms = 1;
  private done: (() => void) | null = null;
  private idle = 0;
  /** Rooms that could still open the door again. */
  owners = 0;

  constructor() { super(KEY); }
  create(): void {
    if (!this.textures.exists('fx-leaf-upper')) { this.textures.addCanvas('fx-leaf-upper', leaf(true)); this.textures.addCanvas('fx-leaf-lower', leaf(false)); }
    this.upper = this.add.image(0, 0, 'fx-leaf-upper').setOrigin(0, 0);
    this.lower = this.add.image(0, 0, 'fx-leaf-lower').setOrigin(0, 0);
    this.bits = this.add.graphics();
    this.place();
  }
  run(close: boolean, ms: number): Promise<void> {
    this.done?.();
    this.from = this.shut; this.to = close ? 1 : 0; this.t = 0; this.idle = 0;
    this.ms = Math.max(1, ms * Math.abs(this.to - this.from));
    this.scene.manager.bringToTop(KEY);
    return new Promise((resolve) => { this.done = resolve; });
  }
  override update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50);
    if (this.t < this.ms || this.done) {
      this.t += dt;
      const k = Math.min(1, this.t / this.ms);
      const before = this.shut;
      if (this.to === 1) {
        // Falls faster and faster, hits, and bounces back a hair.
        const e = k < 0.78 ? (k / 0.78) ** 2.4 : 1 - 0.022 * Math.sin(((k - 0.78) / 0.22) * Math.PI);
        this.shut = this.from + (1 - this.from) * e;
        if (before < 0.99 && k >= 0.78 && this.crumbs.length === 0) this.impact();
      } else {
        // Unlocks with a small jolt before the leaves draw apart.
        const e = k < 0.2 ? 0.02 : 0.02 + 0.98 * (1 - (1 - (k - 0.2) / 0.8) ** 2.2);
        this.shut = this.from * (1 - e);
      }
      if (k >= 1) { this.shut = this.to; const d = this.done; this.done = null; d?.(); }
    } else if (this.shut === 1 && this.owners === 0) {
      // Whoever closed it is gone and nobody took over: never leave the player behind a closed door.
      this.idle += dt;
      if (this.idle > 2000) void this.run(false, 320);
    }
    this.place();
    this.drawCrumbs(dt / 1000);
  }
  private place(): void {
    const show = this.shut > 0.001 || this.crumbs.length > 0;
    this.upper.setVisible(show); this.lower.setVisible(show);
    const gone = Math.round((1 - this.shut) * (MID + TOOTH));
    this.upper.y = -TOOTH / 2 - gone;
    this.lower.y = MID - TOOTH / 2 + gone;
  }
  private impact(): void {
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * VIEW_W, side = Math.random() < 0.5 ? -1 : 1;
      this.crumbs.push({ x, y: MID + seam(x), vx: (Math.random() - 0.5) * 60, vy: side * (10 + Math.random() * 50), t: 0.18 + Math.random() * 0.3 });
    }
  }
  private drawCrumbs(dt: number): void {
    this.bits.clear();
    this.crumbs = this.crumbs.filter((c) => (c.t -= dt) > 0);
    for (const c of this.crumbs) {
      c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 160 * dt;
      this.bits.fillStyle(PALETTE[c.t > 0.25 ? 'bone' : c.t > 0.12 ? 'iron3' : 'iron2']).fillRect(Math.round(c.x), Math.round(c.y), 1, 1);
    }
  }
}

/** The one shutter of this game, created on first use. */
export function shutterFor(game: Phaser.Game): ShutterScene {
  const have = game.scene.getScene(KEY) as ShutterScene | null;
  if (have) return have;
  return game.scene.add(KEY, ShutterScene, true) as ShutterScene;
}
export type { ShutterScene };
