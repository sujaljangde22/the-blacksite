// Door keypad. If the player has read the code, it is on a note stuck beside the pad.
import type { SceneData } from '../contracts';
import type { ColorName } from '../art/palette';
import { clamp, ease, FONT, keycap, Overlay, paper, plate, type Press } from '../ui/kit';
import { textWidth, wrap } from '../ui/paint';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '<'];
const KW = 27, KH = 21;

export class Keypad extends Overlay {
  private id = '';
  private title = '';
  private code = '';
  private known = false;
  private typed = '';
  private at = 4;
  /** Cursor only shows once the arrows or mouse are used; typing digits needs none. */
  private pointing = false;
  private down: Record<string, number> = {};
  private result: { ok: boolean; t: number } | null = null;

  constructor() { super('keypad'); }
  protected open(d: SceneData['keypad']): void {
    this.id = d.id;
    const v = this.ui.keypad(this.id);
    this.title = v.title; this.code = v.code; this.known = v.known;
    this.typed = ''; this.at = 4; this.pointing = false; this.down = {}; this.result = null;
    this.sfx('uiOpen');
  }
  protected raw(e: KeyboardEvent): boolean {
    const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (m) { if (!e.repeat) this.hit(m[1]); return true; }
    if (e.code === 'Backspace') { this.hit('<'); return true; }
    return false;
  }
  protected press(k: Press): void {
    if (k === 'back' || k === 'pause' || k === 'wrist') { this.close(); return; }
    if (k === 'ok') { if (this.pointing) this.hit(KEYS[this.at]); else this.pointing = true; return; }
    if (k === 'other') return;
    if (!this.pointing) { this.pointing = true; this.sfx('uiMove'); return; }
    let x = this.at % 3, y = Math.floor(this.at / 3);
    if (k === 'left') x = (x + 2) % 3; if (k === 'right') x = (x + 1) % 3;
    if (k === 'up') y = (y + 3) % 4; if (k === 'down') y = (y + 1) % 4;
    this.at = y * 3 + x; this.sfx('uiMove');
  }
  private hit(k: string): void {
    if (this.result?.ok) return;
    // Typing over a refused code starts the next one, so no digit is lost.
    if (this.result) { this.result = null; this.typed = ''; }
    this.down[k] = 0.11;
    this.sfx('key', { rate: k === 'C' || k === '<' ? 0.8 : 1 });
    if (k === 'C') { this.typed = ''; return; }
    if (k === '<') { this.typed = this.typed.slice(0, -1); return; }
    this.typed += k;
    if (this.typed.length < 4) return;
    const ok = this.ui.tryCode(this.id, this.typed);
    this.result = { ok, t: 0 };
    this.sfx(ok ? 'keyGood' : 'keyBad');
  }

  protected draw(dt: number): void {
    const p = this.p;
    if (this.result) {
      this.result.t += dt;
      if (this.result.ok && this.result.t > 0.65) { this.result = { ok: true, t: -1e9 }; this.close(null); return; }
      if (!this.result.ok && this.result.t > 0.75) { this.result = null; this.typed = ''; }
    }
    for (const k in this.down) this.down[k] = Math.max(0, this.down[k] - dt);
    const w = 3 * KW + 34, h = 4 * KH + 74;
    const slide = Math.round((1 - ease(this.t * 6)) * (w + 80));
    const shake = this.result && !this.result.ok && this.result.t < 0.3 ? Math.round(Math.sin(this.result.t * 60) * 2) : 0;
    const x = 458 - w + slide + shake, y = Math.round((270 - h - 14) / 2);
    if (this.known) this.note(x - 66, y + 30);
    plate(p, x, y, w, h, 7);
    p.lines(x + (w >> 1), y + 9, wrap(this.title, w - 34), 'frost', 10, { align: 'center' });
    this.display(x + 14, y + 23, w - 28);
    const kx = x + 17, ky = y + 60;
    KEYS.forEach((k, i) => this.button(k, i, kx + (i % 3) * KW, ky + Math.floor(i / 3) * KH));
    const hy = y + h + 6;
    this.hint(x + w - 2, hy, 'Esc', 'Step away', () => this.close(), { right: true, edge: 'ink' });
    const kw = keycap(p, x - 34, hy - 2, '0-9');
    p.text(x - 34 + kw + 4, hy, 'Type', 'mist', { edge: 'ink' });
  }

  private display(x: number, y: number, w: number): void {
    const p = this.p, r = this.result;
    p.rect(x, y, w, 29, 'ink').rect(x, y + 29, w, 1, 'iron1').rect(x + 1, y + 1, w - 2, 27, 'black');
    const c: ColorName = r ? (r.ok ? 'white' : 'red2') : 'frost';
    const cw = Math.floor((w - 12) / 4);
    for (let i = 0; i < 4; i++) {
      const cx = x + 6 + i * cw + ((cw - 12) >> 1);
      const ch = this.typed[i];
      if (ch) p.text(cx, y + 3, ch, c, { font: FONT.big });
      else { p.rect(cx + 1, y + 23, 10, 2, i === this.typed.length && this.t % 0.8 < 0.45 ? 'mist' : 'slate'); }
    }
  }
  private button(k: string, i: number, x: number, y: number): void {
    const p = this.p, held = (this.down[k] ?? 0) > 0, on = this.pointing && i === this.at;
    const w = KW - 4, h = KH - 4, o = held ? 2 : 0;
    p.slab(x - 1, y - 1, w + 2, h + 3, 'ink');
    if (!held) p.slab(x, y + 2, w, h - 1, on ? 'teal0' : 'iron1');
    const face: ColorName = on ? 'teal1' : 'iron2';
    p.slab(x, y + o, w, h - 2, face).rect(x + 1, y + o, w - 2, 1, on ? 'glow' : 'iron3');
    const label = k === 'C' ? 'Clr' : k === '<' ? '\u2190' : k;
    // The numbers people pressed every day have nearly rubbed off. A small reward for looking.
    const worn = this.code.includes(k);
    p.text(x + Math.floor((w - textWidth(label)) / 2), y + 4 + o, label, on || !worn ? 'white' : 'iron3');
    this.hot(`key:${k}`, x, y, w, h + 1, { enter: () => { this.pointing = true; this.at = i; }, click: () => { this.pointing = true; this.at = i; this.hit(k); } });
  }
  private note(x: number, y: number): void {
    const p = this.p;
    const drop = Math.round((1 - ease(clamp((this.t - 0.12) * 5))) * -6);
    y += drop;
    paper(p, x, y, 58, 52, 5);
    // Two strips of tape.
    p.dither(x + 42, y - 4, 22, 8, 'mist', 11).dither(x - 5, y + 44, 18, 8, 'mist', 11);
    p.text(x + 29, y + 8, 'Door code', 'iron1', { align: 'center' });
    p.text(x + 29, y + 21, this.code, 'ink', { font: FONT.head, align: 'center' });
    // A quick line under it, not quite straight.
    p.line(x + 9, y + 40, x + 30, y + 39, 'iron2').line(x + 30, y + 39, x + 50, y + 41, 'iron2');
  }
}
