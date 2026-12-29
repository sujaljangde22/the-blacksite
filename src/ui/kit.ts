// Shared behaviour and parts for every screen: keys, mouse, menus, sliders, key caps, paper and metal.
import Phaser from 'phaser';
import type { AppApi, SfxId, UiGame } from '../contracts';
import type { ColorName } from '../art/palette';
import { keyLabel, type Action, type Settings } from '../core/settings';
import { bakeFonts, FONT } from './font';
import { grain, Paint, textWidth, wrap } from './paint';

// ------------------------------------------------------------------ keys
/** What a key press means on a screen, after the player's own bindings are taken into account. */
export type Press = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'wrist' | 'pause' | 'other';
const FIXED: Record<string, Press> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', NumpadEnter: 'ok', Escape: 'back' };
/** Only used while the player has not given these keys another job. */
const SPARE: Record<string, Press> = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', KeyE: 'ok', Space: 'ok' };
const FROM_ACTION: Partial<Record<Action, Press>> = { up: 'up', down: 'down', left: 'left', right: 'right', use: 'ok', wrist: 'wrist', pause: 'pause' };
export function readPress(code: string, s: Settings): Press {
  if (FIXED[code]) return FIXED[code];
  let bound = false;
  for (const a in s.keys) if (s.keys[a as Action].includes(code)) { const p = FROM_ACTION[a as Action]; if (p) return p; bound = true; }
  return (!bound || code === 'Space') && SPARE[code] ? SPARE[code] : 'other';
}
export const actionKey = (s: Settings, a: Action): string => keyLabel(s.keys[a][0]);

// ------------------------------------------------------------------ base screen
interface Hot { id: string; x: number; y: number; w: number; h: number; click?: (px: number, py: number) => void; enter?: () => void; drag?: (px: number, py: number) => void }

/** A scene that repaints one sheet every frame and turns keys and mouse into plain calls. */
/**
 * Open screens, topmost last. Keys go to the top one only, so one Esc never closes two things.
 * This listens on the window itself: Phaser skips any key whose browser action was already cancelled,
 * and play cancels Tab, Space and the arrows.
 */
const open: Screen[] = [];
let listening = false;
/** Called when the first screen opens, so it runs after the game's own key listener. The other way round, the Esc that closes Pause would open it again. */
function listen(): void {
  if (listening) return;
  listening = true;
  window.addEventListener('keydown', (e) => { open[open.length - 1]?.keydown(e); });
}

export abstract class Screen extends Phaser.Scene {
  protected p!: Paint;
  protected app!: AppApi;
  /** Missing on the title screen, before a game exists. */
  protected ui!: UiGame;
  /** Seconds since the screen opened. */
  protected t = 0;
  /** Id of the clickable area under the pointer. */
  protected over: string | null = null;
  protected mouse = { x: -1, y: -1 };
  private hots: Hot[] = [];
  private held: Hot | null = null;

  create(data: unknown): void {
    bakeFonts(this);
    this.app = this.registry.get('app') as AppApi;
    this.ui = this.registry.get('ui') as UiGame;
    this.t = 0; this.over = null; this.hots = []; this.held = null;
    this.p = new Paint(this);
    listen();
    open.push(this);
    this.input.on('pointermove', this.moved, this);
    this.input.on('pointerdown', this.pressed, this);
    this.input.on('pointerup', () => { this.held = null; });
    this.events.once('shutdown', () => { open.splice(open.indexOf(this), 1); this.input.setDefaultCursor('default'); this.closed(); });
    this.open((data ?? {}) as never);
    this.frame(0);
  }
  update(_time: number, delta: number): void { this.t += Math.min(delta, 100) / 1000; this.frame(Math.min(delta, 100) / 1000); }
  private frame(dt: number): void {
    this.hots.length = 0;
    this.p.clear();
    this.draw(dt);
    this.p.commit();
  }

  /** Called each time the scene starts. */
  protected abstract open(data: never): void;
  protected abstract draw(dt: number): void;
  protected press(_k: Press, _e: KeyboardEvent): void { /* most screens override this */ }
  /** Sees every key first. Return true to stop it there. */
  protected raw(_e: KeyboardEvent): boolean { return false; }
  /** A click that hit nothing clickable. */
  protected clickAway(): void { /* optional */ }
  protected closed(): void { /* optional */ }

  protected sfx(id: SfxId, o?: { gain?: number; pan?: number; rate?: number }): void { this.app?.audio.play(id, o); }
  protected key(a: Action): string { return actionKey(this.app.settings, a); }

  /** Marks an area as clickable for this frame. Later areas sit on top of earlier ones. */
  hot(id: string, x: number, y: number, w: number, h: number, o: Pick<Hot, 'click' | 'enter' | 'drag'>): void { this.hots.push({ id, x, y, w, h, ...o }); }

  /** False once the screen has been told to close but is still on show for the rest of the frame. */
  protected get showing(): boolean { return true; }
  /** True while a screen wants Ctrl, Cmd and Alt as well, to say why they cannot be used. */
  protected get everyKey(): boolean { return false; }

  /** Called by the window listener above, for the topmost screen. */
  keydown(e: KeyboardEvent): void {
    if (!this.showing) return;
    // Browser shortcuts are not for the game: Cmd+1 must not type a 1.
    if (!this.everyKey && (e.ctrlKey || e.metaKey || e.altKey || /^(Control|Meta|OS|Alt)/.test(e.code))) return;
    if (!e.ctrlKey && !e.metaKey && (e.code === 'Tab' || e.code === 'Space' || e.code === 'Backspace' || e.code.startsWith('Arrow') || e.key === "'" || e.key === '/')) e.preventDefault();
    if (this.raw(e)) return;
    const k = readPress(e.code, this.app.settings);
    if (e.repeat && k !== 'up' && k !== 'down' && k !== 'left' && k !== 'right') return;
    this.press(k, e);
  }
  private hotAt(x: number, y: number): Hot | null {
    for (let i = this.hots.length - 1; i >= 0; i--) { const h = this.hots[i]; if (x >= h.x && y >= h.y && x < h.x + h.w && y < h.y + h.h) return h; }
    return null;
  }
  private moved(ptr: Phaser.Input.Pointer): void {
    const x = Math.floor(ptr.x), y = Math.floor(ptr.y);
    this.mouse = { x, y };
    if (this.held?.drag) { this.held.drag(x, y); return; }
    const h = this.hotAt(x, y);
    if ((h?.id ?? null) !== this.over) {
      this.over = h?.id ?? null;
      this.input.setDefaultCursor(h ? 'pointer' : 'default');
      h?.enter?.();
    }
  }
  private pressed(ptr: Phaser.Input.Pointer): void {
    if (!this.showing) return;
    this.moved(ptr);
    const h = this.hotAt(this.mouse.x, this.mouse.y);
    if (!h) { this.clickAway(); return; }
    this.held = h;
    (h.click ?? h.drag)?.(this.mouse.x, this.mouse.y);
  }

  // ---------------------------------------------------------------- shared parts
  /** Key cap followed by what the key does. Returns the x after it. Clickable when `click` is given. */
  hint(x: number, y: number, key: string, label: string, click?: () => void, o: { right?: boolean; edge?: ColorName } = {}): number {
    const kw = capWidth(key), w = kw + 4 + textWidth(label);
    if (o.right) x -= w;
    const lit = this.over === `hint:${label}`;
    keycap(this.p, x, y - 2, key, lit);
    this.p.text(x + kw + 4, y, label, lit ? 'glow' : 'mist', { edge: o.edge });
    if (click) this.hot(`hint:${label}`, x - 2, y - 4, w + 4, 14, { click });
    return x + w;
  }
}

/** For scenes laid over the running game. They close with Esc, and never decide for themselves what comes next. */
export abstract class Overlay extends Screen {
  private leaving = false;
  create(data: unknown): void { this.leaving = false; super.create(data); }
  /** The game may have put another screen in this one's place since the last frame, and that one must not be closed from here. */
  protected get showing(): boolean {
    const now = (this.ui as UiGame & { overlay?: string | null }).overlay;
    return !this.leaving && (now === undefined || now === this.scene.key);
  }
  protected close(sound: SfxId | null = 'uiClose'): void {
    if (!this.showing) return;
    this.leaving = true;
    if (sound) this.sfx(sound);
    this.ui.closeOverlay();
  }
}

// ------------------------------------------------------------------ key caps
export const capWidth = (label: string): number => Math.max(11, textWidth(label) + 6);
/** 11 pixels tall, drawn as a physical key seen from above. */
export function keycap(p: Paint, x: number, y: number, label: string, lit = false): number {
  const w = capWidth(label);
  x = Math.round(x); y = Math.round(y);
  p.slab(x - 1, y - 1, w + 2, 13, 'ink');
  p.slab(x, y, w, 11, lit ? 'teal1' : 'iron1').rect(x + 1, y, w - 2, 9, lit ? 'cyan' : 'iron3').rect(x, y + 1, w, 7, lit ? 'cyan' : 'iron3');
  p.rect(x + 1, y + 1, w - 2, 7, lit ? 'glow' : 'bone');
  p.text(x + Math.floor((w - textWidth(label)) / 2), y + 1, label, 'ink');
  return w;
}

// ------------------------------------------------------------------ motion
export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const ease = (v: number): number => 1 - (1 - clamp(v)) ** 3;
export const easeIn = (v: number): number => clamp(v) ** 3;
/** Runs past the end and settles, for parts that seat with a knock. */
export const seat = (v: number): number => { const x = clamp(v); return x < 0.7 ? 1.08 * easeInOut(x / 0.7) : 1.08 - 0.08 * easeInOut((x - 0.7) / 0.3); };
export const easeInOut = (v: number): number => { const x = clamp(v); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; };
/** Seconds between beats of the slow pulse behind everything. */
export const PULSE = 4;

// ------------------------------------------------------------------ menus
export interface MenuItem { id: string; label: string; /** Second line in small print. */ note?: string }
/**
 * A column of choices hung on a cable. The plug slides to the one that is selected, which steps out of line.
 * `y` positions are worked out from the items, so notes simply make a row taller.
 */
export class Menu {
  index = 0;
  private plug = -1;
  private out: number[] = [];
  constructor(public items: MenuItem[], private pick: (id: string) => void, private sfx: (id: SfxId) => void) {}
  get current(): MenuItem { return this.items[this.index]; }
  set(items: MenuItem[], index = 0): void { this.items = items; this.index = index; this.plug = -1; this.out = []; }
  focus(i: number): void { if (i !== this.index) { this.index = i; this.sfx('uiMove'); } }
  press(k: Press): boolean {
    const n = this.items.length;
    if (k === 'up') this.focus((this.index + n - 1) % n);
    else if (k === 'down') this.focus((this.index + 1) % n);
    else if (k === 'ok') this.pick(this.current.id);
    else return false;
    return true;
  }
  private rowHeight = (m: MenuItem): number => (m.note ? 26 : 16);
  height(): number { return this.items.reduce((a, m) => a + this.rowHeight(m), 0); }
  draw(s: Screen, p: Paint, x: number, y: number, w: number, dt: number, shown = 1): void {
    const tops: number[] = [];
    let yy = y;
    for (const m of this.items) { tops.push(yy); yy += this.rowHeight(m); }
    const goal = tops[this.index] + 3;
    if (this.plug < 0) this.plug = goal;
    this.plug += (goal - this.plug) * Math.min(1, dt * 22);
    if (Math.abs(goal - this.plug) < 0.6) this.plug = goal;
    // cable with a tap at each choice
    const len = Math.round((yy - y - 6) * shown);
    p.rect(x + 2, y - 4, 1, len + 4, 'slate');
    tops.forEach((ty, i) => { if (ty + 3 - y <= len) p.rect(x + 1, ty + 3, 3, 1, i === this.index ? 'cyan' : 'steel'); });
    const py = Math.round(this.plug);
    if (py - y <= len) { p.rect(x, py - 3, 5, 7, 'ink').rect(x + 1, py - 2, 3, 5, 'glow').rect(x + 4, py - 1, 3, 1, 'cyan').rect(x + 4, py + 1, 3, 1, 'cyan'); }
    this.items.forEach((m, i) => {
      const ty = tops[i];
      if (ty - y > len) return;
      const on = i === this.index;
      const want = on ? 4 : 0;
      this.out[i] = this.out[i] ?? want;
      this.out[i] += (want - this.out[i]) * Math.min(1, dt * 20);
      const tx = x + 11 + Math.round(this.out[i]);
      p.text(tx, ty, m.label, on ? 'glow' : 'frost');
      if (m.note) p.text(tx, ty + 11, m.note, on ? 'mist' : 'haze');
      s.hot(`menu:${m.id}`, x, ty - 4, w, this.rowHeight(m), { enter: () => this.focus(i), click: () => { this.focus(i); this.pick(m.id); } });
    });
  }
}

// ------------------------------------------------------------------ paper and metal
/** Four small corner ticks, as on a printed form. */
export function registration(p: Paint, x: number, y: number, w: number, h: number, c: ColorName, n = 4): void {
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w - 1, y, -1, 1], [x, y + h - 1, 1, -1], [x + w - 1, y + h - 1, -1, -1]]) {
    p.rect(dx > 0 ? cx : cx - n + 1, cy, n, 1, c).rect(cx, dy > 0 ? cy : cy - n + 1, 1, n, c);
  }
}
/** Bars and gaps from a seed, like the edge of a printed label. */
export function barcode(p: Paint, x: number, y: number, w: number, h: number, c: ColorName, seed: number): void {
  for (let i = 0, k = 0; i < w; k++) { const bar = 1 + Math.floor(grain(k, 1, seed) * 2.6), gap = 1 + Math.floor(grain(k, 2, seed) * 2.2); p.rect(x + i, y, Math.min(bar, w - i), h, c); i += bar + gap; }
}
export function screw(p: Paint, x: number, y: number, turn = 0): void {
  p.rect(x + 1, y, 3, 5, 'iron2').rect(x, y + 1, 5, 3, 'iron2').rect(x + 1, y + 1, 3, 3, 'iron1').px(x + 1, y, 'iron3').px(x, y + 1, 'iron3');
  if (turn % 3 === 0) p.rect(x + 1, y + 2, 3, 1, 'ink'); else if (turn % 3 === 1) p.line(x + 1, y + 1, x + 3, y + 3, 'ink'); else p.line(x + 3, y + 1, x + 1, y + 3, 'ink');
}
/** Painted steel sheet with a lit top edge, scratches and a hard shadow. */
export function plate(p: Paint, x: number, y: number, w: number, h: number, seed = 1, o: { screws?: boolean } = {}): void {
  p.slab(x + 3, y + 3, w, h, 'ink', 2);
  p.slab(x, y, w, h, 'ink', 2);
  p.slab(x + 1, y + 1, w - 2, h - 2, 'iron0', 2);
  p.rect(x + 3, y + 1, w - 6, 1, 'iron2').rect(x + 1, y + 3, 1, h - 6, 'iron1').rect(x + 2, y + 2, 1, 1, 'iron2');
  p.rect(x + 3, y + h - 2, w - 6, 1, 'black').rect(x + w - 2, y + 3, 1, h - 6, 'black');
  const n = Math.round((w * h) / 520);
  for (let i = 0; i < n; i++) {
    const sx = x + 5 + Math.floor(grain(i, 3, seed) * (w - 20)), sy = y + 5 + Math.floor(grain(i, 5, seed) * (h - 10));
    const len = 2 + Math.floor(grain(i, 7, seed) * 7);
    p.rect(sx, sy, len, 1, grain(i, 9, seed) > 0.35 ? 'iron1' : 'coal');
  }
  if (o.screws !== false) { screw(p, x + 5, y + 5, seed); screw(p, x + w - 10, y + 5, seed + 1); screw(p, x + 5, y + h - 10, seed + 2); screw(p, x + w - 10, y + h - 10, seed + 4); }
}
/** Sheet of paper, bone on dark, with a hard shadow and a few fibres. */
export function paper(p: Paint, x: number, y: number, w: number, h: number, seed = 1): void {
  p.rect(x + 2, y + 2, w, h, 'ink').rect(x, y, w, h, 'bone').rect(x, y + h - 1, w, 1, 'iron3').rect(x + w - 1, y, 1, h, 'iron3');
  for (let i = 0; i < (w * h) / 420; i++) p.rect(x + 2 + Math.floor(grain(i, 1, seed) * (w - 6)), y + 2 + Math.floor(grain(i, 2, seed) * (h - 4)), 1 + Math.floor(grain(i, 3, seed) * 2), 1, 'frost');
}
/** Embossed label tape: dark strip, raised lettering. Width follows the words unless given. */
export function tape(p: Paint, x: number, y: number, text: string, on: boolean, o: { w?: number; dim?: boolean } = {}): number {
  const w = o.w ?? textWidth(text) + 8;
  p.rect(x + 1, y + 1, w, 11, 'ink');
  p.rect(x, y, w, 11, on ? 'teal1' : o.dim ? 'black' : 'coal').rect(x, y, w, 1, on ? 'cyan' : 'navy');
  // torn ends
  p.px(x, y + 3, 'ink').px(x, y + 7, 'ink').px(x + w - 1, y + 1, 'ink').px(x + w - 1, y + 5, 'ink').px(x + w - 1, y + 9, 'ink');
  p.text(x + 4, y + 2, text, on ? 'white' : o.dim ? 'haze' : 'frost');
  return w;
}
/** Ten punched holes; the first `value` tenths are lit through. */
export function punchSlider(p: Paint, x: number, y: number, value: number, on: boolean): void {
  const n = Math.round(value * 10);
  for (let i = 0; i < 10; i++) {
    const hx = x + i * 8;
    if (i < n) p.rect(hx, y, 5, 7, on ? 'glow' : 'mist'); else p.rect(hx, y, 5, 7, 'coal').rect(hx + 1, y + 1, 3, 5, 'ink').rect(hx, y + 6, 5, 1, on ? 'steel' : 'navy');
  }
}
/** Two-way switch: the word that applies sits in the lit half. */
export function twoWay(p: Paint, x: number, y: number, words: [string, string], second: boolean, on: boolean): number {
  let cx = x;
  words.forEach((w, i) => {
    const is = (i === 1) === second, ww = textWidth(w) + 8;
    if (is) p.rect(cx, y - 2, ww, 11, on ? 'teal1' : 'navy').rect(cx, y + 8, ww, 1, on ? 'glow' : 'mist');
    p.text(cx + 4, y, w, is ? (on ? 'white' : 'bone') : 'steel');
    cx += ww;
  });
  return cx - x;
}
export { FONT, Paint, textWidth, wrap };
export const clock = (sec: number): string => { const s = Math.max(0, Math.floor(sec)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };
