// What the player sees while playing. Nothing is boxed; everything sits on the picture with a dark edge.
import Phaser from 'phaser';
import type { AppApi, HudView, UiGame } from '../contracts';
import type { ColorName } from '../art/palette';
import { bakeFonts, FONT } from '../ui/font';
import { boltIcon, figure, itemIcon, MARK } from '../ui/icons';
import { actionKey, capWidth, clamp, ease, keycap } from '../ui/kit';
import { Paint, textWidth, wrap } from '../ui/paint';

type Kind = 'info' | 'item' | 'warn' | 'save';
interface Toast { text: string; kind: Kind; t: number }
const TOAST_FOR: Record<Kind, number> = { info: 4, item: 3.4, warn: 3.4, save: 2.2 };
const OBJECTIVE_FOR = 7;
const ARCS = 5;

export class Hud extends Phaser.Scene {
  private p!: Paint;
  private ui!: UiGame;
  private app!: AppApi;
  private toasts: Toast[] = [];
  private waiting = 0;
  private machine = false;
  private objective = '';
  private objectiveAge = 0;
  private prompt: HudView['prompt'] = null;
  private promptAge = 0;
  private carried = 0;
  private heldFor = 0;
  private bolts = 0;
  private boltFlash = 0;
  private drawn = '';
  /** Soft shade behind the readout, the clock and what is carried, so all of them read on pale floor and on black. */
  private shade!: { readout: HTMLCanvasElement; clock: HTMLCanvasElement; carry: HTMLCanvasElement };
  private t = 0;

  constructor() { super('hud'); }

  create(): void {
    bakeFonts(this);
    this.ui = this.registry.get('ui') as UiGame;
    this.app = this.registry.get('app') as AppApi;
    this.p = new Paint(this);
    this.toasts = []; this.objective = ''; this.objectiveAge = 0; this.prompt = null; this.promptAge = 0; this.carried = 0;
    this.bolts = -1; this.boltFlash = 0; this.drawn = ''; this.t = 0;
    // Dithered dark that thins out in every direction, so it has no edge to read as a box.
    const p = this.p, soft = (w: number, h: number, level: (x: number, y: number) => number, most = 12) => p.bake(w, h, () => { for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) p.dither(x, y, 2, 2, 'ink', clamp(level(x, y)) * most); });
    this.shade = {
      readout: soft(112, 52, (x, y) => 1.9 - Math.hypot(Math.max(0, x - 40) / 40, Math.max(0, 34 - y) / 18) * 1.25, 16),
      carry: soft(118, 34, (x, y) => 1.9 - Math.hypot(Math.max(0, 52 - x) / 30, Math.max(0, 18 - y) / 12) * 1.25, 15),
      clock: soft(172, 64, (x, y) => 1.35 - Math.hypot((x - 86) / 78, y / 58) * 1.35),
    };
  }

  /** After a restart, what was said before it no longer applies. */
  hush(): void { this.toasts = []; }
  /** Short message at the lower right. The same words are never stacked twice. */
  toast(text: string, kind: Kind): void {
    this.toasts = this.toasts.filter((q) => q.text !== text);
    this.toasts.push({ text, kind, t: 0 });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 100) / 1000;
    const v = this.ui.hud();
    this.t += dt;
    // Pause and the wrist device darken the picture. Cut-off words showing through that would only be noise.
    this.p.image.setVisible(!['pause', 'wrist'].some((k) => this.scene.isActive(k) || this.scene.isPaused(k)));
    if (v.objective !== this.objective) { this.objective = v.objective; this.objectiveAge = 0; }
    this.objectiveAge += dt;
    // An open machine has its key hints down there, so only the newest message shows, on the bottom line, and the rest wait.
    this.machine = ['panel', 'terminal', 'keypad'].some((k) => this.scene.isActive(k));
    this.waiting = this.machine ? Math.max(0, this.toasts.length - 1) : 0;
    this.toasts.forEach((q, i) => { if (i >= this.waiting) q.t += dt; });
    this.toasts = this.toasts.filter((q) => q.t < TOAST_FOR[q.kind]);
    if (v.prompt?.text !== this.prompt?.text) this.promptAge = 0;
    this.prompt = v.prompt; this.promptAge += dt;
    // A step is over in an instant, so its mark stays up long enough to read before it fades.
    if (v.noise >= this.carried) { this.carried = v.noise; this.heldFor = 0.3; }
    else if ((this.heldFor -= dt) < 0) this.carried = Math.max(v.noise, this.carried - 140 * dt);
    if (this.bolts >= 0 && v.bolts !== this.bolts) this.boltFlash = 0.35;
    this.bolts = v.bolts; this.boltFlash = Math.max(0, this.boltFlash - dt);

    // Repaint only when something on it would look different.
    const alert = v.mood !== 'patrol' || v.alarm || v.awareness > 0.02;
    const state = [
      this.machine, v.lit, v.hidden, v.move, Math.round((this.carried / 16) * 4), v.bolts, this.boltFlash > 0, v.items.join(), v.wedgePlaced,
      this.objectiveAge < Math.max(1.5, this.objective.length / 42 + 0.1) || (this.objectiveAge > OBJECTIVE_FOR && this.objectiveAge < OBJECTIVE_FOR + 1.2) ? this.t : this.objective,
      v.prompt ? `${v.prompt.text}${Math.round(v.prompt.x)}:${Math.round(v.prompt.y)}${v.prompt.ok}${this.promptAge < 0.3 ? this.t : ''}` : '',
      alert ? this.t : '', this.toasts.length ? this.t : '',
      v.timer === null ? '' : Math.floor(v.timer * 10), v.lift === null ? '' : Math.floor(v.lift * 4),
    ].join('|');
    if (state === this.drawn) return;
    this.drawn = state;
    const p = this.p;
    p.clear();
    this.edges(v);
    this.drawObjective();
    this.instrument(v);
    this.carry(v);
    this.drawToasts();
    if (v.timer !== null) this.timer(v.timer, v.lift); else if (v.lift !== null) this.lift(v.lift, this.machine ? 38 : 10);
    if (v.prompt) this.drawPrompt(v.prompt);
    p.commit();
  }

  /** Corner brackets that lengthen as something works out where you are. Each mood has its own stroke. */
  private edges(v: HudView): void {
    const p = this.p;
    const calmFlash = this.app.settings.reducedFlash;
    const chase = v.mood === 'chase' || v.alarm;
    if (!chase && v.mood === 'patrol' && v.awareness < 0.03) return;
    if (v.mood === 'return' && !v.alarm && v.awareness < 0.03) return;
    const a = chase ? 1 : clamp(Math.max(v.awareness, v.mood === 'suspicious' || v.mood === 'search' ? 0.4 : 0));
    const lx = Math.round(12 + a * 76), ly = Math.round(8 + a * 44);
    const arms: [number, number, number, number, number][] = [];
    for (const right of [false, true]) for (const low of [false, true]) {
      arms.push([right ? 480 - lx : 0, low ? 269 : 0, lx, 0, low ? -1 : 1]);
      arms.push([right ? 479 : 0, low ? 270 - ly : 0, 0, ly, right ? -1 : 1]);
    }
    const march = v.mood === 'search' ? Math.floor(this.t * 10) : 0;
    for (const [x, y, w, h, s] of arms) {
      const n = Math.max(w, h);
      const at = (i: number, d: number, c: ColorName) => (w ? p.px(x + i, y + d * s, c) : p.px(x + d * s, y + i, c));
      for (let i = 0; i < n; i++) {
        const from = (w ? x > 0 : y > 0) ? n - 1 - i : i; // distance from the corner
        if (chase) {
          const deep = 2 + (calmFlash ? 1 : Math.round(1 + Math.sin(this.t * 9)));
          const fall = Math.max(0, Math.ceil(deep * (1 - from / n) * 1.6));
          for (let d = 0; d < Math.min(deep, fall); d++) at(i, d, d === 0 ? 'red2' : (i + d) % 2 ? 'red1' : 'red2');
        } else if (v.mood === 'suspicious' || v.mood === 'search') {
          if ((from + 900 - march) % 6 < 4) { at(i, 0, 'amber2'); if (from < n * 0.6) at(i, 1, 'amber1'); }
        } else if (from % 3 === 0) at(i, 0, 'haze');
      }
    }
  }

  private drawObjective(): void {
    if (!this.objective) return;
    const age = this.objectiveAge, gone = age - OBJECTIVE_FOR;
    if (gone > 1) return;
    const n = Math.ceil(age * 42);
    this.p.dissolve(1 - clamp(gone), () => {
      const w = textWidth(this.objective);
      const run = Math.round(ease(age * 1.6) * (w + 8));
      this.p.rect(9, 20, run, 3, 'ink').rect(10, 21, Math.max(0, run - 2), 1, 'haze').rect(10, 19, 1, 3, 'haze');
      this.p.text(10, 10, this.objective, 'bone', { edge: 'ink', upTo: n });
    });
  }

  /** The figure stands in a pool that is lit or not; the arcs beside it count how many tiles the last step carried. */
  private instrument(v: HudView): void {
    const p = this.p, x = 10, base = 261;
    const pool = (c: ColorName, grow: number) => { p.rect(x + 3 - grow, base - 2, 11 + 2 * grow, 1, c).rect(x + 1 - grow, base - 1, 15 + 2 * grow, 1, c).rect(x - grow, base, 17 + 2 * grow, 1, c).rect(x + 1 - grow, base + 1, 15 + 2 * grow, 1, c).rect(x + 3 - grow, base + 2, 11 + 2 * grow, 1, c); };
    p.stamp(this.shade.readout, 0, 218);
    pool('ink', 1); p.rect(x + 3, base - 3, 11, 7, 'ink');
    if (v.hidden) {
      // Shut behind slats.
      p.rect(x + 1, base - 18, 15, 20, 'ink').frame(x + 2, base - 17, 13, 18, 'steel');
      figure(p, x + 4, base - 15, 'idle', 'slate', null);
      for (let i = 0; i < 5; i++) p.rect(x + 4, base - 15 + i * 3, 9, 1, 'haze');
      p.rect(x + 13, base - 8, 1, 3, 'mist');
    } else if (v.lit) {
      pool('frost', 0);
      p.dither(x, base - 1, 17, 3, 'mist', 4);
      figure(p, x + 4, base - 15, v.move, 'white', 'ink');
      // Two hard slivers of the light it stands in.
      p.line(x - 1, base - 13, x + 1, base - 17, 'frost').line(x + 17, base - 13, x + 15, base - 17, 'frost');
    } else {
      pool('slate', 0);
      p.dither(x, base - 1, 17, 3, 'ink', 8);
      figure(p, x + 4, base - 15, v.move, 'haze', 'ink');
    }
    p.text(x + 24, base - 4, v.hidden ? 'Hidden' : v.lit ? 'In light' : 'In the dark', v.hidden ? 'haze' : v.lit ? 'white' : 'mist', { edge: 'ink' });
    const tiles = this.carried / 16;
    for (let i = 0; i < ARCS; i++) {
      const ax = x + 25 + i * 7, r = 2 + i, cy = base - 12, f = tiles - i;
      const on = f > 0.2, c: ColorName = f > 0.75 ? 'white' : on ? 'mist' : 'haze';
      const arc = (dx: number, dy: number, col: ColorName) => p.rect(ax + 1 + dx, cy - r + 1 + dy, on ? 2 : 1, 2 * r - 1, col).rect(ax + dx, cy - r + dy, on ? 2 : 1, 1, col).rect(ax + dx, cy + r + dy, on ? 2 : 1, 1, col);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) arc(dx, dy, 'ink');
      arc(0, 0, c);
    }
  }

  private carry(v: HudView): void {
    const p = this.p, y = 253;
    if (!v.bolts && !v.items.length) return;
    p.stamp(this.shade.carry, 362, 236);
    let x = 470;
    // Empty places only show how many more fit, so they need a bolt beside them to make sense.
    if (v.bolts) for (let i = 2; i >= 0; i--) { x -= 8; const held = i < v.bolts; boltIcon(p, x, y - (this.boltFlash > 0.2 && held ? 1 : 0), held); }
    x -= 6;
    const order = (['fuse', 'wedge', 'card2', 'card1'] as const).filter((i) => v.items.includes(i) && !(i === 'wedge' && v.wedgePlaced));
    for (const id of order) { x -= 15; itemIcon(p, id, x, y); }
  }

  private drawToasts(): void {
    const p = this.p;
    // A power panel stands on the right with its keys below it, so there the message goes to its left.
    const beside = this.scene.isActive('panel');
    let y = beside ? 208 : this.machine ? 256 : 238;
    // Left of the most that can be carried.
    const edge = beside ? 238 : this.machine ? 372 : 470;
    for (let i = this.toasts.length - 1; i >= this.waiting; i--) {
      const q = this.toasts[i], left = TOAST_FOR[q.kind] - q.t;
      const rows = beside ? wrap(q.text, 200) : [q.text];
      y -= (rows.length - 1) * 11;
      const inn = ease(q.t * 5);
      const c: ColorName = q.kind === 'warn' ? 'amber3' : q.kind === 'save' ? 'mist' : 'bone';
      p.dissolve(Math.min(clamp(left * 3), 0.25 + inn), () => {
        const x = edge + Math.round((1 - inn) * 14);
        rows.forEach((r, n) => p.text(x, y + n * 11, r, c, { align: 'right', edge: 'ink' }));
        const mx = x - textWidth(rows[0]) - 13;
        const mark = q.kind === 'item' ? null : MARK[q.kind];
        if (mark) {
          for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.art(mx + dx, y - 1 + dy, mark, { '#': 'ink' });
          p.art(mx, y - 1, mark, { '#': q.kind === 'warn' ? 'amber2' : 'haze' });
          if (q.kind === 'save') p.rect(mx + 1, y + 1, Math.min(7, Math.floor(q.t * 14)), 1, 'white');
        } else p.rect(mx + 3, y + 1, 6, 6, 'ink').rect(mx + 4, y + 2, 4, 4, 'bone');
      });
      y -= 13;
    }
  }

  /** The clock and the lift marks move left of an open machine, which would cover half of them. */
  private timer(sec: number, lift: number | null): void {
    const p = this.p, mid = this.machine ? 206 : 240, late = sec <= 20;
    const s = Math.max(0, sec), m = Math.floor(s / 60), r = Math.floor(s) % 60, tenth = Math.floor(s * 10) % 10;
    const blink = late && !this.app.settings.reducedFlash && s % 1 > 0.86;
    const c: ColorName = late ? (blink ? 'red3' : 'red2') : 'bone';
    const main = `${m}:${String(r).padStart(2, '0')}`;
    const w = textWidth(main, FONT.big), w2 = textWidth('0', FONT.head) + 5;
    const x = mid - Math.floor((w + w2) / 2);
    p.stamp(this.shade.clock, mid - 86, 0);
    p.text(x, 9, main, c, { font: FONT.big, edge: 'ink' });
    p.text(x + w + 2, 9 + 24 - 15, `.${tenth}`, late ? 'red2' : 'mist', { font: FONT.head, edge: 'ink' });
    if (lift === null) p.text(mid, 38, 'until the lift seals', late ? 'red3' : 'mist', { align: 'center', edge: 'ink' });
    else this.lift(lift, 38);
  }
  /** One mark for each second until the doors open. */
  private lift(sec: number, y: number): void {
    const p = this.p, mid = this.machine ? 184 : 240, total = 20, x = mid - total * 3;
    const done = clamp(1 - sec / total) * total;
    p.rect(x - 2, y - 2, total * 6 + 3, 9, 'ink');
    for (let i = 0; i < total; i++) p.rect(x + i * 6, y, 5, 5, i < Math.floor(done) ? 'frost' : i < done && this.t % 0.6 < 0.3 ? 'mist' : 'navy');
    p.text(mid, y + 10, sec <= 0 ? 'The lift is here' : 'Lift arriving', sec <= 0 ? 'white' : 'mist', { align: 'center', edge: 'ink' });
  }

  private drawPrompt(q: NonNullable<HudView['prompt']>): void {
    const p = this.p, key = actionKey(this.app.settings, 'use');
    const tw = textWidth(q.text), kw = q.ok ? capWidth(key) + 5 : 12;
    const w = kw + tw;
    const rise = Math.round((1 - ease(this.promptAge * 6)) * 5);
    const x = Math.round(clamp(q.x - w / 2, 6, 474 - w)), y = Math.round(clamp(q.y - 14, 30, 236)) + rise;
    if (q.ok) { keycap(p, x, y - 2, key); p.text(x + kw, y, q.text, 'white', { edge: 'ink' }); }
    else {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) p.art(x + dx, y - 1 + dy, MARK.shut, { '#': 'ink' });
      p.art(x, y - 1, MARK.shut, { '#': 'amber2' });
      p.text(x + kw, y, q.text, 'amber3', { edge: 'ink' });
    }
  }
}
