// The wrist device: items, logs and map. The game is paused while it is raised.
// It is strapped across the forearm, so the sleeve shows on one side and the wrist, with its ward band, on the other.
import type { SceneData } from '../contracts';
import type { ItemId, RoomId } from '../core/types';
import { ITEMS } from '../content/items';
import { CODES, LOGS, type LogEntry } from '../content/logs';
import { boltIcon, itemIcon } from '../ui/icons';
import { barcode, clamp, ease, FONT, keycap, Overlay, readPress, registration, screw, type Press } from '../ui/kit';
import { grain, wrap } from '../ui/paint';

const TABS = ['Items', 'Logs', 'Map'] as const;
/** The screen area. */
const S = { x: 66, y: 30, w: 348, h: 188 };
const READ_KEY = 'blacksite.read.v1';
interface Thing { id: ItemId | 'bolts' | 'code'; name: string; use: string; code?: string }

const readMarks = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(READ_KEY) ?? '[]') as string[]); } catch { return new Set(); } };
/** A new game starts with every log unread. */
export const forgetMarks = (): void => { try { localStorage.removeItem(READ_KEY); } catch { /* nothing kept */ } };
const keepMarks = (m: Set<string>): void => { try { localStorage.setItem(READ_KEY, JSON.stringify([...m])); } catch { /* marks last for this visit */ } };

export class Wrist extends Overlay {
  private tab = 0;
  private item = 0;
  private log = 0;
  private page = 0;
  private read = new Set<string>();
  private logs: LogEntry[] = [];
  private things: Thing[] = [];
  /** Opened by picking up a log, so Use puts the device away again. */
  private fromLog = false;
  private turnedAt = 0;

  constructor() { super('wrist'); }
  protected open(d: SceneData['wrist']): void {
    const st = this.ui.state;
    this.logs = LOGS.filter((l) => st.logs.includes(l.id));
    this.read = new Set([...readMarks()].filter((id) => st.logs.includes(id)));
    this.things = (['card1', 'card2', 'wedge', 'fuse'] as const).filter((i) => st.items.includes(i)).map((id) => ({ id, ...ITEMS[id] }));
    if (st.bolts > 0) this.things.push({ id: 'bolts', name: `${ITEMS.bolts.name}, ${st.bolts}`, use: ITEMS.bolts.use });
    for (const l of this.logs) if (CODES[l.id]) this.things.push({ id: 'code', name: `Door code ${CODES[l.id]}`, use: `From the log "${l.title}". It is shown beside the keypad when you need it.`, code: CODES[l.id] });
    this.item = 0; this.page = 0; this.turnedAt = -9;
    this.fromLog = false;
    // Start on the first unread log, or the newest.
    const fresh = this.logs.findIndex((l) => !this.read.has(l.id));
    this.log = fresh >= 0 ? fresh : Math.max(0, this.logs.length - 1);
    if (d.log) {
      const i = this.logs.findIndex((l) => l.id === d.log);
      if (i >= 0) { this.tab = 1; this.log = i; this.fromLog = true; }
    }
    this.mark();
    this.sfx('uiOpen');
  }
  private mark(): void {
    if (this.tab !== 1 || !this.logs[this.log]) return;
    this.read.add(this.logs[this.log].id); keepMarks(this.read);
  }
  private setTab(i: number): void { if (i === this.tab || i < 0 || i > 2) return; this.tab = i; this.page = 0; this.turnedAt = this.t; this.sfx('uiSelect'); this.mark(); }
  private setLog(i: number): void { if (i === this.log || !this.logs[i]) return; this.log = i; this.page = 0; this.turnedAt = this.t; this.sfx('uiMove'); this.mark(); }

  protected raw(e: KeyboardEvent): boolean {
    const m = readPress(e.code, this.app.settings) === 'other' ? /^(?:Digit|Numpad)([123])$/.exec(e.code) : null;
    if (m) this.setTab(Number(m[1]) - 1);
    return !!m;
  }
  protected press(k: Press): void {
    if (k === 'back' || k === 'wrist' || k === 'pause') { this.close(); return; }
    if (k === 'left' || k === 'right') { this.setTab(clamp(this.tab + (k === 'left' ? -1 : 1), 0, 2)); return; }
    const step = k === 'up' ? -1 : k === 'down' ? 1 : 0;
    if (this.tab === 0 && step && this.things.length > 1) { this.item = (this.item + step + this.things.length) % this.things.length; this.sfx('uiMove'); }
    if (this.tab === 1 && step && this.logs.length > 1) this.setLog((this.log + step + this.logs.length) % this.logs.length);
    if (k === 'ok' && this.tab === 1 && this.logs.length) {
      const pages = this.pages(this.logs[this.log]).length;
      if (this.page < pages - 1) { this.page++; this.turnedAt = this.t; this.sfx('uiMove'); }
      else if (this.fromLog) this.close();
      else if (pages > 1) { this.page = 0; this.sfx('uiMove'); }
    }
  }

  protected draw(): void {
    const p = this.p;
    p.dither(0, 0, 480, 270, 'ink', 11);
    const rise = Math.round((1 - ease(this.t * 5)) * 250);
    p.ctx.save(); p.ctx.translate(0, rise);
    this.arm();
    this.body();
    // The picture on the screen comes up a line at a time when it changes.
    const scan = clamp((this.t - Math.max(0.12, this.turnedAt)) * 7);
    p.clip(S.x, S.y, S.w, Math.max(0, Math.round(S.h * scan)), () => { if (this.tab === 0) this.items(); else if (this.tab === 1) this.reading(); else this.map(); });
    if (scan < 1) p.rect(S.x, S.y + Math.round(S.h * scan), S.w, 1, 'mist');
    p.ctx.restore();
  }

  // ---------------------------------------------------------------- the thing itself
  private arm(): void {
    const p = this.p;
    // Sleeve, left. Ward-issue cotton, gathered where the strap pulls it.
    p.rect(0, 22, 60, 226, 'ink').rect(0, 24, 60, 222, 'slate').rect(0, 24, 60, 3, 'steel').rect(0, 238, 60, 8, 'navy');
    for (let i = 0; i < 9; i++) {
      const y = 38 + i * 23 + Math.floor(grain(i, 1, 3) * 8), len = 14 + Math.floor(grain(i, 2, 3) * 26);
      p.line(52, y, 52 - len, y + 5 - Math.floor(grain(i, 3, 3) * 9), 'navy').line(52, y + 1, 52 - len + 4, y + 6 - Math.floor(grain(i, 3, 3) * 9), 'steel');
    }
    p.dither(0, 200, 60, 40, 'navy', 6);
    // Wrist, right.
    p.rect(420, 34, 60, 202, 'ink').rect(420, 36, 60, 198, 'amber0').rect(420, 42, 60, 170, 'skin1').dither(420, 208, 60, 10, 'skin1', 7).dither(420, 38, 60, 4, 'skin1', 9);
    p.dither(420, 56, 60, 8, 'skin2', 4).dither(420, 64, 60, 44, 'skin2', 9).dither(420, 108, 60, 14, 'skin2', 4);
    p.line(430, 104, 446, 92, 'amber0').line(446, 92, 479, 86, 'amber0').line(434, 152, 479, 160, 'amber0');
    // Ward band: a strip of printed plastic, worn long enough to curl.
    p.rect(449, 32, 21, 206, 'ink').rect(450, 34, 19, 202, 'frost').rect(450, 34, 2, 202, 'bone').rect(467, 34, 2, 202, 'mist').dither(450, 204, 19, 32, 'mist', 8);
    p.rect(454, 78, 11, 1, 'steel').rect(454, 150, 11, 1, 'steel');
    p.ctx.save(); p.ctx.translate(456, 84); this.bars(); p.ctx.restore();
    for (const ox of [454, 461]) p.rect(ox + 2, 157, 3, 13, 'ink').rect(ox, 159, 2, 2, 'ink');
    // Strap above and below.
    for (const [y, h] of [[0, 16], [250, 20]]) {
      p.rect(168, y, 144, h, 'ink').rect(170, y, 140, h, 'coal').rect(170, y, 2, h, 'navy').rect(308, y, 2, h, 'black');
      for (let i = 0; i < 6; i++) p.rect(188 + i * 20, y + 5, 5, 5, 'ink').rect(188 + i * 20, y + 9, 5, 1, 'navy');
    }
  }
  private bars(): void { for (let i = 0, y = 0; y < 58; i++) { const b = 1 + Math.floor(grain(i, 4, 8) * 3); this.p.rect(0, y, 8, b, 'ink'); y += b + 1 + Math.floor(grain(i, 5, 8) * 2.4); } }

  private body(): void {
    const p = this.p, x = 50, y = 12, w = 380, h = 242;
    p.slab(x + 4, y + 4, w, h, 'ink', 6);
    p.slab(x, y, w, h, 'ink', 6).slab(x + 1, y + 1, w - 2, h - 2, 'iron1', 6).slab(x + 3, y + 3, w - 5, h - 5, 'iron0', 5);
    p.rect(x + 8, y + 1, w - 16, 1, 'iron2');
    // Rubbed corners, showing the metal under the paint.
    for (let i = 0; i < 26; i++) { const c = i % 4, a = Math.floor(grain(i, 1, 5) * 9), b = Math.floor(grain(i, 2, 5) * 9); p.px((c & 1 ? x + w - 6 - a : x + 5 + a), (c & 2 ? y + h - 6 - b : y + 5 + b), 'iron2'); }
    screw(p, x + 5, y + 118, 1); screw(p, x + w - 10, y + 118, 2);
    // Screen well
    p.rect(S.x - 4, S.y - 4, S.w + 8, S.h + 8, 'ink').rect(S.x - 4, S.y + S.h + 4, S.w + 8, 1, 'iron2').rect(S.x + S.w + 4, S.y - 4, 1, S.h + 8, 'iron1');
    p.rect(S.x, S.y, S.w, S.h, 'black');
    // Three keys under the screen. The one in use stays down.
    const ky = S.y + S.h + 9;
    TABS.forEach((name, i) => {
      const on = i === this.tab, kx = S.x + i * 62, hov = this.over === `tab:${i}`, o = on ? 2 : 0;
      p.rect(kx, ky, 58, 18, 'ink');
      if (!on) p.rect(kx + 1, ky + 13, 56, 4, 'black');
      p.rect(kx + 1, ky + 1 + o, 56, 13, on ? 'teal1' : hov ? 'iron2' : 'iron1').rect(kx + 1, ky + 1 + o, 56, 1, on ? 'cyan' : 'iron2');
      p.text(kx + 29, ky + 4 + o, name, on ? 'white' : hov ? 'glow' : 'bone', { align: 'center' });
      this.hot(`tab:${i}`, kx, ky, 58, 18, { click: () => this.setTab(i) });
      if (i === 1 && this.logs.some((l) => !this.read.has(l.id))) p.rect(kx + 51, ky + 4 + o, 3, 3, 'glow');
    });
    const hx = S.x + S.w;
    const label = this.fromLog && this.tab === 1 ? this.key('use') : this.key('wrist');
    this.hint(hx, ky + 5, label, 'Put away', () => this.close(), { right: true });
    keycap(p, S.x + 194, ky + 3, '\u2190'); keycap(p, S.x + 208, ky + 3, '\u2192');
  }

  // ---------------------------------------------------------------- items
  private items(): void {
    const p = this.p, x = S.x + 8, y = S.y + 8;
    if (!this.things.length) { p.text(S.x + S.w / 2, S.y + 84, 'You are carrying nothing yet', 'haze', { align: 'center' }); return; }
    this.things.forEach((q, i) => {
      const ry = y + i * 20, on = i === this.item;
      if (on) p.rect(x - 4, ry - 2, 138, 18, 'teal0').rect(x - 4, ry - 2, 2, 18, 'glow');
      if (q.id === 'bolts') boltIcon(p, x + 7, ry + 2, true); else if (q.id === 'code') p.rect(x + 4, ry + 1, 12, 11, 'bone').rect(x + 6, ry + 4, 8, 1, 'steel').rect(x + 6, ry + 7, 6, 1, 'steel'); else itemIcon(p, q.id, x + 3, ry + 2);
      p.text(x + 24, ry + 4, q.name, on ? 'white' : 'mist');
      this.hot(`item:${i}`, x - 4, ry - 2, 138, 18, { enter: () => { if (this.item !== i) { this.item = i; this.sfx('uiMove'); } } });
    });
    const q = this.things[this.item];
    const vx = S.x + 156, vw = S.w - 164;
    p.rect(S.x + 146, S.y + 8, 1, S.h - 16, 'slate');
    // Inspection field: dots every four pixels with the object laid on it.
    for (let j = 0; j < 20; j++) p.dots(vx, S.y + 10 + j * 4, vw, 'navy', 4);
    registration(p, vx, S.y + 8, vw, 82, 'steel', 5);
    this.picture(q, vx + (vw >> 1), S.y + 49);
    p.text(vx, S.y + 100, q.name, 'white');
    p.rect(vx, S.y + 111, vw, 1, 'slate');
    p.lines(vx, S.y + 118, wrap(q.use, vw), 'frost', 11);
  }
  /** The object drawn large, centred on a point. */
  private picture(q: Thing, cx: number, cy: number): void {
    const p = this.p;
    if (q.id === 'card1' || q.id === 'card2') {
      const x = cx - 38, y = cy - 24, two = q.id === 'card2';
      p.slab(x + 3, y + 3, 76, 48, 'ink', 2).slab(x, y, 76, 48, 'bone', 2).rect(x + 2, y + 47, 72, 1, 'iron3').rect(x, y + 34, 76, 8, two ? 'ink' : 'slate');
      p.rect(x + 32, y + 3, 12, 3, 'black');
      p.rect(x + 6, y + 10, 18, 20, 'mist').rect(x + 12, y + 13, 6, 7, 'steel').rect(x + 9, y + 22, 12, 8, 'steel');
      // Someone has scratched the face out.
      p.line(x + 8, y + 12, x + 20, y + 19, 'bone').line(x + 9, y + 18, x + 21, y + 13, 'bone');
      p.rect(x + 29, y + 13, 20, 2, 'iron3').rect(x + 29, y + 18, 14, 1, 'iron3').rect(x + 29, y + 21, 17, 1, 'iron3').rect(x + 29, y + 24, 9, 1, 'iron3');
      p.text(x + 68, y + 11, two ? 'II' : 'I', 'ink', { font: FONT.head, align: 'right' });
      barcode(p, x + 6, y + 36, 40, 4, 'bone', two ? 7 : 3);
    } else if (q.id === 'wedge') {
      const x = cx - 40, y = cy - 14;
      for (let i = 0; i < 80; i++) { const h = Math.round(4 + (i / 79) * 22); p.rect(x + i, y + 28 - h, 1, h, 'skin2').rect(x + i, y + 28 - h, 1, 2, 'bone'); }
      p.rect(x, y + 28, 80, 4, 'skin1').rect(x + 80, y + 2, 5, 30, 'skin1').rect(x + 3, y + 33, 84, 2, 'ink');
      for (let i = 0; i < 6; i++) p.rect(x + 20 + i * 9 + (i % 2) * 3, y + 25 - i * 2, 10, 1, 'skin1');
      p.rect(x + 60, y + 14, 8, 1, 'skin1').rect(x + 57, y + 18, 13, 1, 'skin1');
    } else if (q.id === 'fuse') {
      const x = cx - 44, y = cy - 12;
      p.rect(x + 4, y + 25, 86, 3, 'ink');
      for (const ex of [x, x + 70]) p.rect(ex, y + 1, 18, 22, 'iron3').rect(ex, y + 3, 18, 3, 'bone').rect(ex, y + 17, 18, 6, 'iron2').rect(ex + (ex === x ? 14 : 2), y + 1, 2, 22, 'iron2');
      p.rect(x + 18, y, 52, 24, 'bone').rect(x + 18, y + 18, 52, 6, 'iron3').rect(x + 18, y + 2, 52, 2, 'white').rect(x + 27, y + 8, 34, 7, 'steel').rect(x + 28, y + 9, 32, 5, 'black').line(x + 28, y + 11, x + 59, y + 11, 'frost');
    } else if (q.id === 'bolts') {
      const n = this.ui.state.bolts;
      for (let i = 0; i < n; i++) {
        const x = cx - n * 15 + i * 30 + 4, y = cy - 22 + (i % 2) * 5;
        p.rect(x + 4, y + 45, 20, 2, 'ink');
        p.slab(x, y, 22, 12, 'iron3', 2).rect(x + 2, y, 18, 2, 'bone').rect(x + 6, y + 2, 1, 10, 'iron2').rect(x + 15, y + 2, 1, 10, 'iron2').rect(x + 16, y + 2, 5, 8, 'iron2').rect(x + 2, y + 11, 18, 2, 'iron1');
        for (let k = 0; k < 30; k += 3) p.rect(x + 7, y + 13 + k, 9, 2, 'iron3').rect(x + 13, y + 13 + k, 3, 2, 'iron2').rect(x + 8, y + 15 + k, 8, 1, 'iron1').rect(x + 7, y + 13 + k, 1, 2, 'bone');
      }
    } else {
      p.rect(cx - 34, cy - 20, 70, 42, 'ink').rect(cx - 36, cy - 22, 70, 42, 'bone').rect(cx - 36, cy + 19, 70, 1, 'iron3');
      p.text(cx - 1, cy - 14, q.code ?? '', 'ink', { font: FONT.big, align: 'center' });
      p.rect(cx - 26, cy + 13, 50, 1, 'iron3');
    }
  }

  // ---------------------------------------------------------------- logs
  private readonly pane = { x: S.x + 126, w: S.w - 134, h: S.h - 46 };
  /** Splits a log into screenfuls, never breaking a paragraph unless it is longer than a screen. */
  private pages(l: LogEntry): string[][] {
    const room = Math.floor(this.pane.h / 11);
    const out: string[][] = [[]];
    for (const para of l.body) {
      const rows = wrap(para, this.pane.w);
      let cur = out[out.length - 1];
      if (cur.length && cur.length + 1 + rows.length > room) { cur = []; out.push(cur); }
      if (cur.length) cur.push('');
      cur.push(...rows);
    }
    return out;
  }
  private reading(): void {
    const p = this.p, x = S.x + 6;
    if (!this.logs.length) { p.text(S.x + S.w / 2, S.y + 84, 'No logs found yet', 'haze', { align: 'center' }); return; }
    this.logs.forEach((l, i) => {
      const ry = S.y + 9 + i * 16, on = i === this.log;
      if (on) p.rect(x - 2, ry - 4, 113, 15, 'teal0').rect(x - 2, ry - 4, 2, 15, 'glow');
      if (!this.read.has(l.id)) p.rect(x + 3, ry + 2, 3, 3, 'glow'); else p.rect(x + 4, ry + 3, 1, 1, 'steel');
      p.text(x + 10, ry, l.title, on ? 'white' : this.read.has(l.id) ? 'mist' : 'frost');
      this.hot(`log:${l.id}`, x - 2, ry - 4, 113, 15, { click: () => this.setLog(i) });
    });
    p.text(x + 10, S.y + S.h - 15, `${this.logs.length} of ${LOGS.length} found`, 'haze');
    p.rect(S.x + 119, S.y + 8, 1, S.h - 16, 'slate');
    const l = this.logs[this.log], pg = this.pages(l), { x: tx, w } = this.pane;
    p.text(tx, S.y + 9, l.title, 'white');
    p.text(tx, S.y + 20, l.from, 'haze');
    p.dots(tx, S.y + 31, w, 'steel', 2);
    let y = S.y + 38;
    for (const row of pg[Math.min(this.page, pg.length - 1)]) { if (row) { p.text(tx, y, row, 'frost'); y += 11; } else y += 6; }
    if (pg.length > 1) {
      const more = this.page < pg.length - 1;
      p.text(tx + w, S.y + S.h - 15, `${this.page + 1} of ${pg.length}`, 'haze', { align: 'right' });
      if (more || !this.fromLog) this.hint(tx, S.y + S.h - 15, this.key('use'), more ? 'Next page' : 'First page', () => this.press('ok'));
    }
  }

  // ---------------------------------------------------------------- map
  private map(): void {
    const p = this.p, rooms = this.ui.map();
    const RW = 104, RH = 42;
    const at: Record<RoomId, { x: number; y: number }> = {
      security: { x: S.x + 122, y: S.y + 8 }, lab: { x: S.x + 6, y: S.y + 60 }, storage: { x: S.x + 122, y: S.y + 60 }, reactor: { x: S.x + 238, y: S.y + 60 }, lift: { x: S.x + 6, y: S.y + 112 },
    };
    const seen = (r: RoomId) => rooms.find((q) => q.room === r)?.visited ?? false;
    const link = (a: RoomId, b: RoomId, pts: [number, number][]) => {
      const known = seen(a) && seen(b);
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let k = 0; k <= n; k++) if (known || k % 4 < 1) { const lx = x0 + Math.sign(x1 - x0) * k, ly = y0 + Math.sign(y1 - y0) * k; p.rect(lx, ly, known ? 2 : 1, known ? 2 : 1, known ? 'haze' : 'steel'); }
      }
    };
    link('lab', 'storage', [[at.lab.x + RW, at.lab.y + 26], [at.storage.x, at.lab.y + 26]]);
    link('storage', 'reactor', [[at.storage.x + RW, at.lab.y + 26], [at.reactor.x, at.lab.y + 26]]);
    link('security', 'storage', [[at.security.x + 74, at.security.y + RH], [at.security.x + 74, at.storage.y]]);
    link('lab', 'lift', [[at.lab.x + 30, at.lab.y + RH], [at.lab.x + 30, at.lift.y]]);
    if (this.ui.state.flags.includes('hatch') || (seen('security') && seen('lab'))) link('lab', 'security', [[at.lab.x + 60, at.lab.y], [at.lab.x + 60, at.security.y + 22], [at.security.x, at.security.y + 22]]);
    for (const r of rooms) {
      const { x, y } = at[r.room], h = 14 + r.zones.length * 14;
      p.rect(x, y, RW, h, 'black');
      if (!r.visited) {
        for (let k = 0; k < RW; k += 3) p.px(x + k, y, 'steel').px(x + k, y + h - 1, 'steel');
        for (let k = 0; k < h; k += 3) p.px(x, y + k, 'steel').px(x + RW - 1, y + k, 'steel');
        p.text(x + (RW >> 1), y + (h >> 1) - 3, 'Not visited', 'steel', { align: 'center' });
        continue;
      }
      p.text(x + 5, y + 4, r.name, r.here ? 'white' : 'mist');
      if (r.here) {
        const b = this.t % 1 < 0.6;
        const mx = x + RW - 13; p.rect(mx + 2, y + 3, 3, 7, b ? 'glow' : 'teal1').rect(mx + 1, y + 4, 5, 5, b ? 'glow' : 'teal1').rect(mx, y + 5, 7, 3, b ? 'glow' : 'teal1').rect(mx + 2, y + 5, 3, 3, 'ink');
      }
      r.zones.forEach((z, i) => {
        const zy = y + 14 + i * 14;
        if (z.on) { p.rect(x + 1, zy, RW - 2, 13, 'mist').dither(x + 1, zy, RW - 2, 13, 'frost', 8); p.text(x + 5, zy + 3, z.name, 'ink'); p.text(x + RW - 5, zy + 3, 'lit', 'ink', { align: 'right' }); }
        else { p.rect(x + 1, zy, RW - 2, 13, 'ink'); p.text(x + 5, zy + 3, z.name, 'haze'); p.text(x + RW - 5, zy + 3, 'dark', 'steel', { align: 'right' }); }
      });
      p.frame(x, y, RW, h, r.here ? 'mist' : 'steel').rect(x, y + 13, RW, 1, r.here ? 'mist' : 'steel');
    }
    // What to do next, in words, for anyone who has lost the thread.
    const ox = S.x + 122, oy = S.y + 124;
    p.text(ox, oy, 'Now', 'haze');
    p.rect(ox, oy + 10, S.w - 128, 1, 'slate');
    p.lines(ox, oy + 16, wrap(this.ui.hud().objective, S.w - 130), 'frost', 11);
    const ly = S.y + S.h - 14;
    p.rect(ox, ly - 1, 9, 9, 'mist').dither(ox, ly - 1, 9, 9, 'frost', 8); p.text(ox + 13, ly, 'Lit', 'haze');
    p.frame(ox + 34, ly - 1, 9, 9, 'steel'); p.text(ox + 47, ly, 'Dark', 'haze');
    const mx = ox + 78; p.rect(mx + 2, ly, 3, 7, 'glow').rect(mx + 1, ly + 1, 5, 5, 'glow').rect(mx, ly + 2, 7, 3, 'glow').rect(mx + 2, ly + 2, 3, 3, 'ink'); p.text(mx + 11, ly, 'You are here', 'haze');
  }
}
