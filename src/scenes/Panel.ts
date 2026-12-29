// The breaker panel. Feeds are cartridge fuses: each one sits in a zone's socket or in the spare rack, and
// switching a zone visibly carries one across. The game keeps running behind, so the left half stays clear.
import type { PanelView, PanelZone, SceneData } from '../contracts';
import { ROOM_NAMES } from '../content/zones';
import type { ColorName } from '../art/palette';
import { clamp, ease, easeIn, FONT, Overlay, plate, seat, tape, type Press } from '../ui/kit';
import { grain, textWidth, wrap } from '../ui/paint';

interface Spot { x: number; y: number }
/** A fuse on the move or at rest. `at` is a zone id, or 'rack0', 'rack1'... */
interface Fuse { at: string; from: Spot; t: number; gone?: boolean; vy?: number; fall?: number }
const MOVE = 0.26;
const FW = 24, FH = 9;

export class Panel extends Overlay {
  private id = '';
  private view!: PanelView;
  private row = 0;
  private fuses: Fuse[] = [];
  /** Where each socket was drawn last frame. */
  private spots = new Map<string, Spot>();
  private sparks: { x: number; y: number; vx: number; vy: number; t: number }[] = [];
  private confirm: null | 'no' | 'yes' = null;
  private cover = 0;
  private closeAt = Infinity;
  private done = false;

  constructor() { super('panel'); }

  protected open(d: SceneData['panel']): void {
    this.id = d.id;
    this.view = this.ui.panel(this.id);
    this.fuses = []; this.spots.clear(); this.sparks = []; this.confirm = null; this.cover = 0; this.closeAt = Infinity; this.done = false;
    // Always the same place, so hands can learn it. In the escape, the first zone of this room.
    this.row = this.view.mode === 'blackout' ? Math.max(0, this.view.zones.findIndex((z) => z.here)) : 0;
    for (const z of this.view.zones) if (z.on) this.fuses.push({ at: z.id, from: { x: 0, y: 0 }, t: 1 });
    this.stock();
    this.sfx('panelOpen');
  }
  private get live(): boolean { return this.view.mode === 'route' || this.view.mode === 'blackout'; }
  private get rows(): number { return (this.live ? this.view.zones.length : 0) + (this.view.canShutDown ? 1 : 0); }
  private get onShut(): boolean { return this.view.canShutDown && this.row === (this.live ? this.view.zones.length : 0); }

  /** Fills the rack with whatever is not in a socket. */
  private stock(): void {
    const v = this.view;
    if (v.mode !== 'route') return;
    const spare = Math.max(0, v.feeds - v.used);
    for (let i = 0; i < spare; i++) if (!this.fuses.some((f) => f.at === `rack${i}`)) this.fuses.push({ at: `rack${i}`, from: { x: 0, y: 0 }, t: 1 });
  }
  /** Compares the panel before and after, and sends fuses from the sockets that lost one to those that gained one. */
  private follow(next: PanelView): void {
    const was = new Set(this.view.zones.filter((z) => z.on).map((z) => z.id as string));
    const is = new Set(next.zones.filter((z) => z.on).map((z) => z.id as string));
    const lost = [...was].filter((z) => !is.has(z)), won = [...is].filter((z) => !was.has(z));
    this.view = next;
    if (!lost.length && !won.length) return;
    const rack = () => this.fuses.filter((f) => f.at.startsWith('rack')).map((f) => f.at).sort();
    const send = (f: Fuse, to: string) => { const s = this.spots.get(f.at); f.from = s ? { ...s } : { x: 0, y: 0 }; f.at = to; f.t = s ? 0 : 1; };
    for (const z of won) {
      const src = lost.shift() ?? rack().pop();
      const f = this.fuses.find((q) => q.at === src);
      if (f) send(f, z); else this.fuses.push({ at: z, from: { x: 0, y: 0 }, t: 1 });
    }
    for (const z of lost) {
      const f = this.fuses.find((q) => q.at === z);
      if (!f) continue;
      if (next.mode === 'route') { let i = 0; while (rack().includes(`rack${i}`)) i++; send(f, `rack${i}`); } else { f.gone = true; f.vy = -60; f.fall = 0; }
    }
  }

  private act(): void {
    if (this.done) return;
    if (!this.rows) { this.close(); return; }
    if (this.onShut) { this.confirm = 'no'; this.sfx('uiSelect'); return; }
    if (this.closeAt < Infinity) return;
    const z = this.view.zones[this.row], mode = this.view.mode;
    if (!this.ui.toggleZone(this.id, z.id)) { this.sfx('denied'); return; }
    this.sfx('feedOff');
    this.follow(this.ui.panel(this.id));
    if (mode === 'blackout') this.closeAt = this.t + 0.7;
  }
  protected press(k: Press): void {
    if (this.done) return;
    if (this.confirm) {
      if (k === 'back' || k === 'pause') { this.confirm = null; this.sfx('uiBack'); }
      else if (k === 'left' || k === 'right' || k === 'up' || k === 'down') { this.confirm = this.confirm === 'no' ? 'yes' : 'no'; this.sfx('uiMove'); }
      else if (k === 'ok') this.answer(this.confirm);
      return;
    }
    if (k === 'back' || k === 'pause' || k === 'wrist') { this.close(); return; }
    if (k === 'ok') { this.act(); return; }
    if ((k === 'up' || k === 'down') && this.rows > 1) this.select((this.row + (k === 'up' ? this.rows - 1 : 1)) % this.rows);
  }
  private select(i: number): void { if (i !== this.row && !this.confirm) { this.row = i; this.sfx('uiMove'); } }
  private answer(a: 'no' | 'yes'): void {
    this.confirm = null;
    if (a === 'no') { this.sfx('uiBack'); return; }
    this.done = true;
    this.sfx('blackout');
    this.ui.shutDown();
  }

  // ---------------------------------------------------------------- drawing
  protected draw(dt: number): void {
    const p = this.p;
    if (this.t >= this.closeAt) { this.closeAt = Infinity; this.close(null); return; }
    if (!this.done) this.follow(this.ui.panel(this.id));
    const v = this.view, big = v.zones.length <= 2;
    const list = v.mode === 'dead' ? [] : v.zones;
    const rh = big ? 27 : v.canShutDown ? 14 : 15;
    const roomGap = v.canShutDown ? 1 : 3;
    let body = 0;
    list.forEach((z, i) => { body += rh + (!big && i && list[i - 1].room !== z.room ? roomGap : 0); });
    if (v.mode === 'dead') body = 62;
    const shutH = v.canShutDown ? 25 : 0;
    const w = big ? 206 : 224, h = 45 + body + shutH + 46 + (big ? 6 : 0);
    const x = (big ? 470 : 475) - w + Math.round((1 - ease(this.t * 6)) * (w + 20)), y = Math.max(3, Math.round((270 - h - 14) / 2));
    this.cover += ((this.onShut ? 1 : 0) - this.cover) * Math.min(1, dt * 14);

    plate(p, x, y, w, h, 3);
    // Name, painted on and worn.
    p.text(x + 16, y + 7, v.title, 'mist', { font: FONT.head });
    for (let i = 0; i < 14; i++) p.rect(x + 16 + Math.floor(grain(i, 1, 9) * (w - 40)), y + 7 + Math.floor(grain(i, 2, 9) * 15), 1 + Math.floor(grain(i, 3, 9) * 2), 1, 'iron0');
    p.rect(x + 14, y + 26, w - 28, 1, 'iron2');
    for (let i = x + 14; i < x + w - 14; i += 8) p.rect(i, y + 27, 1, 2, 'iron1');

    this.spots.clear();
    if (v.mode === 'route') this.rack(x + 14, y + 31, w - 28);
    else p.text(x + 16, y + 32, v.mode === 'blackout' ? 'Ten seconds of dark, one zone, once' : v.mode === 'spent' ? 'Used' : 'No supply', v.mode === 'blackout' ? 'bone' : 'iron3');

    let ry = y + 46;
    list.forEach((z, i) => {
      if (!big && i && list[i - 1].room !== z.room) ry += roomGap;
      this.zoneRow(z, i, x + (big ? 12 : 9), ry, w - (big ? 24 : 18), rh, big, i === 0 || list[i - 1].room !== z.room);
      ry += rh;
    });
    if (v.mode === 'dead') { this.shutters(x + 14, ry, w - 28, body - 6); ry += body; }
    if (big) ry += 6;
    if (v.canShutDown) { this.shutRow(x + 12, ry + 2, w - 24); ry += shutH; }
    this.drawFuses(dt);
    this.card(x + 12, ry + 3, w - 24, 38);

    // What the keys do, under the plate.
    const hy = y + h + 6;
    let hx = x + 2;
    if (this.live && !this.confirm) {
      const z = v.zones[this.row];
      const verb = this.onShut ? 'Lift the cover' : v.mode === 'blackout' ? 'Black it out' : z?.on ? 'Cut it' : 'Light it';
      hx = this.hint(hx, hy, this.key('use'), verb, () => this.act(), { edge: 'ink' }) + 10;
    }
    this.hint(x + w - 2, hy, 'Esc', 'Step away', () => (this.confirm ? this.press('back') : this.close()), { right: true, edge: 'ink' });
    if (this.done) p.dither(x, y, w, h, 'ink', 12);
  }

  private socket(x: number, y: number, on: boolean): void {
    const p = this.p;
    p.rect(x, y, FW + 6, FH + 2, 'ink').rect(x, y + FH + 2, FW + 6, 1, 'iron1').rect(x + 1, y + 1, FW + 4, 1, 'black');
    // spring clips and the wire behind them
    p.rect(x + 9, y + 5, FW - 12, 1, 'iron0');
    for (const cx of [x + 3, x + FW - 1]) p.rect(cx, y + 2, 4, FH - 2, on ? 'steel' : 'iron1').rect(cx + 1, y + 3, 2, FH - 4, 'black');
  }
  private rack(x: number, y: number, w: number): void {
    const p = this.p, v = this.view;
    const slots = Math.max(1, v.feeds);
    p.text(x + 2, y + 2, v.feeds === 1 ? 'Spare feed' : 'Spare feeds', 'iron3');
    for (let i = 0; i < slots; i++) {
      const sx = x + w - (slots - i) * (FW + 4) - 2;
      p.rect(sx, y, FW + 2, FH + 1, 'black').rect(sx, y + FH + 1, FW + 2, 1, 'iron1').rect(sx, y, FW + 2, 1, 'ink');
      this.spots.set(`rack${i}`, { x: sx + 1, y: y + 1 });
    }
  }
  private zoneRow(z: PanelZone, i: number, x: number, y: number, w: number, h: number, big: boolean, first: boolean): void {
    const p = this.p, on = this.live && i === this.row && !this.confirm;
    const seated = this.fuses.some((f) => f.at === z.id && f.t >= 1 && !f.gone);
    const mid = y + (h >> 1);
    const sx = big ? x + 4 : x + 60;
    if (!big && first) p.text(x + 54, mid - 3, ROOM_NAMES[z.room], z.here ? 'bone' : 'iron3', { align: 'right' });
    if (!big && first && z.here) p.rect(x + 54 - textWidth(ROOM_NAMES[z.room]), mid + 6, textWidth(ROOM_NAMES[z.room]), 1, 'iron3');
    // Painted line from the socket out to the lamp.
    p.rect(sx + FW + 6, mid, x + w - 12 - (sx + FW + 6), 1, seated ? 'mist' : 'iron1');
    this.socket(sx, mid - 6, seated);
    this.spots.set(z.id, { x: sx + 3, y: mid - 5 });
    if (on) { p.frame(sx - 1, mid - 7, FW + 8, FH + 5, 'glow'); p.rect(sx - 5, mid - 1, 3, 3, 'glow'); }
    tape(p, sx + FW + 12, mid - 6, z.name, on, { dim: !seated });
    const lx = x + w - 12;
    p.slab(lx - 1, mid - 4, 9, 9, 'ink', 2);
    if (seated) p.slab(lx, mid - 3, 7, 7, 'frost', 2).rect(lx + 1, mid - 2, 3, 2, 'white').rect(lx + 2, mid + 2, 4, 1, 'mist'); else p.slab(lx, mid - 3, 7, 7, 'coal', 2).rect(lx + 1, mid - 2, 2, 1, 'iron1');
    p.text(lx - 5, mid - 3, seated ? 'lit' : 'dark', 'ink', { align: 'right', edge: 'iron0' });
    p.text(lx - 5, mid - 3, seated ? 'lit' : 'dark', seated ? 'white' : 'iron3', { align: 'right' });
    if (this.view.mode === 'spent') for (let k = 0; k < 7; k++) p.rect(sx + 4 + Math.floor(grain(k, i, 4) * 20), mid - 6 + Math.floor(grain(k, i, 5) * 11), 2, 1, 'black');
    if (this.live && !this.confirm) this.hot(`zone:${z.id}`, x, y, w, h, { enter: () => this.select(i), click: () => { this.select(i); this.act(); } });
  }
  private drawFuse(x: number, y: number, live: boolean, lift: number): void {
    const p = this.p;
    x = Math.round(x); y = Math.round(y);
    const up = Math.round(lift * 5);
    if (up > 0) p.rect(x + up, y + up, FW, FH, 'ink');
    y -= up;
    const metal: ColorName = 'iron3', body: ColorName = live ? 'bone' : 'iron3';
    p.rect(x, y + 1, 5, FH - 2, metal).rect(x + FW - 5, y + 1, 5, FH - 2, metal).rect(x, y + FH - 3, 5, 2, 'iron2').rect(x + FW - 5, y + FH - 3, 5, 2, 'iron2').rect(x + 1, y + 1, 3, 1, 'bone').rect(x + FW - 4, y + 1, 3, 1, 'bone');
    p.rect(x + 5, y, FW - 10, FH, body).rect(x + 5, y + FH - 2, FW - 10, 2, live ? 'iron3' : 'iron2').rect(x + 5, y, 1, FH, 'iron2');
    // glass slot with the wire inside
    p.rect(x + 8, y + 3, FW - 16, 3, live ? 'steel' : 'iron0');
    if (live) { const k = Math.floor(this.t * 16) % (FW - 12); p.rect(x + 8, y + 4, FW - 16, 1, 'frost'); if (k < FW - 17) p.rect(x + 8 + k, y + 4, 2, 1, 'white'); }
  }
  private drawFuses(dt: number): void {
    const flying: (() => void)[] = [];
    for (const f of this.fuses) {
      const to = this.spots.get(f.at);
      if (f.gone) {
        f.vy = (f.vy ?? 0) + 640 * dt; f.fall = (f.fall ?? 0) + f.vy * dt;
        if (to) { const fy = f.fall; flying.push(() => this.drawFuse(to.x - 8, to.y + fy, false, 0.8)); }
        continue;
      }
      if (!to) continue;
      if (f.t < 1) {
        const before = f.t;
        f.t = Math.min(1, f.t + dt / MOVE);
        const k = f.t, go = seat(clamp((k - 0.12) / 0.76));
        const lift = k < 0.15 ? k / 0.15 : k > 0.86 ? 1 - easeIn((k - 0.86) / 0.14) : 1;
        const fx = f.from.x + (to.x - f.from.x) * go, fy = f.from.y + (to.y - f.from.y) * go;
        flying.push(() => this.drawFuse(fx, fy, false, lift));
        if (before < 1 && f.t >= 1 && !f.at.startsWith('rack')) {
          this.sfx('feedOn');
          for (let i = 0; i < 7; i++) this.sparks.push({ x: to.x + (i % 2 ? FW : 0), y: to.y + 4, vx: (i % 2 ? 1 : -1) * (20 + 50 * Math.random()), vy: -50 * Math.random() - 10, t: 0 });
        }
      } else this.drawFuse(to.x, to.y, !f.at.startsWith('rack') && !this.done, 0);
    }
    this.fuses = this.fuses.filter((f) => !f.gone || (f.fall ?? 0) < 260);
    flying.forEach((d) => d());
    for (const s of this.sparks) { s.t += dt; s.vy += 260 * dt; s.x += s.vx * dt; s.y += s.vy * dt; this.p.px(s.x, s.y, s.t < 0.1 ? 'white' : 'frost'); }
    this.sparks = this.sparks.filter((s) => s.t < 0.28);
  }

  /** A card in a holder: the plain-language result of switching the selected zone. */
  private card(x: number, y: number, w: number, h: number): void {
    const p = this.p, v = this.view;
    p.rect(x, y, w, h, 'black').rect(x, y + h, w, 1, 'iron1');
    p.rect(x + 3, y + 2, w - 6, h - 4, 'bone').rect(x + 3, y + h - 3, w - 6, 1, 'iron3');
    p.rect(x, y + 6, 4, h - 12, 'iron1').rect(x + w - 4, y + 6, 4, h - 12, 'iron1');
    const tx = x + 10, tw = w - 22;
    const say = (rows: [string, ColorName][]) => rows.forEach(([s, c], i) => p.text(tx, y + 5 + i * 10, s, c));
    const z = v.zones[this.row];
    if (this.confirm) {
      say([['Every zone goes dark and stays dark.', 'ink']]);
      const opts = [['no', 'Leave it running'], ['yes', 'Shut it down']] as const;
      let ox = tx;
      for (const [id, label] of opts) {
        const on = this.confirm === id, ow = textWidth(label) + 10;
        p.rect(ox, y + 18, ow, 13, on ? (id === 'yes' ? 'red1' : 'teal1') : 'iron3').rect(ox + 1, y + 19, ow - 2, 11, on ? (id === 'yes' ? 'red2' : 'teal1') : 'bone');
        p.text(ox + 5, y + 21, label, on ? 'white' : 'iron1');
        this.hot(`answer:${id}`, ox, y + 16, ow, 17, { enter: () => { if (this.confirm && this.confirm !== id) { this.confirm = id; this.sfx('uiMove'); } }, click: () => this.answer(id) });
        ox += ow + 6;
      }
      return;
    }
    if (v.mode === 'dead') { p.lines(tx, y + 5, wrap('No supply here until the grid is linked, at the console in the Control Room.', tw), 'ink', 10); return; }
    if (this.onShut) { p.lines(tx, y + 5, wrap('The lift stops too. The way out is the maintenance ladder, which needs no power.', tw), 'ink', 10); return; }
    if (v.mode === 'spent') { p.lines(tx, y + 5, wrap('This panel has blown. It will not switch another zone.', tw), 'ink', 10); return; }
    if (!z) return;
    // The door it runs is named too, unless the machines alone fill the line.
    const does = (machines: string, door: string): string => {
      if (!z.wakes) return z.runs ? `${door} the ${z.runs}` : 'No machines there';
      const full = `${machines} ${z.wakes}, ${z.runs}`;
      return z.runs && textWidth(full) <= tw ? full : `${machines} ${z.wakes}`;
    };
    const stops = does('Stops', 'Shuts off');
    if (v.mode === 'blackout') { say([[`Black out the ${z.name}`, 'ink'], [stops, 'iron1'], ['The power returns after ten seconds', 'iron1']]); return; }
    if (z.on) { say([[`Cut the ${z.name}`, 'ink'], [stops, 'iron1'], ['Its feed goes back to the rack', 'iron1']]); return; }
    const cost = v.sheds ? `The ${v.sheds} goes dark` : 'Uses a spare feed';
    say([[`Light the ${z.name}`, 'ink'], [does('Wakes', 'Powers'), 'ink'], [cost, 'iron1']]);
  }
  /** Drawn shut when the panel has no supply. */
  private shutters(x: number, y: number, w: number, h: number): void {
    const p = this.p;
    p.rect(x, y, w, h, 'ink').rect(x + 1, y + 1, w - 2, h - 2, 'iron0');
    for (let i = 0; i * 6 < h - 4; i++) p.rect(x + 2, y + 2 + i * 6, w - 4, 1, 'iron2').rect(x + 2, y + 3 + i * 6, w - 4, 3, 'iron1').rect(x + 2, y + 6 + i * 6, w - 4, 1, 'black');
    p.rect(x + (w >> 1) - 12, y + h - 10, 24, 4, 'ink').rect(x + (w >> 1) - 11, y + h - 10, 22, 2, 'iron2');
  }
  private shutRow(x: number, y: number, w: number): void {
    const p = this.p, on = this.onShut;
    p.rect(x + 2, y, w - 4, 1, 'iron2');
    const cy = y + 7;
    // Lever under a hinged red cover.
    p.rect(x + 6, cy, 24, 15, 'ink').rect(x + 8, cy + 2, 20, 11, 'black');
    p.rect(x + 16, cy + 3, 4, 9, 'iron2').rect(x + 16, cy + 3, 4, 2, 'bone');
    const lift = Math.round(this.cover * 5);
    const drop = 14 - lift * 2; // the cover swings up towards you, so it looks shorter as it opens
    p.rect(x + 6, cy - lift, 24, drop, 'red1').rect(x + 7, cy - lift, 22, drop - 3, 'red2').rect(x + 8, cy - lift, 20, 1, 'red3');
    if (!lift) p.rect(x + 14, cy + 9, 8, 2, 'red1');
    p.text(x + 36, cy + 4, 'Shut the reactor down for good', on ? 'glow' : 'bone');
    if (on) p.rect(x + 1, cy + 6, 3, 3, 'glow').rect(x + 36, cy + 13, textWidth('Shut the reactor down for good'), 1, 'cyan');
    if (!this.confirm) this.hot('shut', x, y, w, 24, { enter: () => this.select(this.rows - 1), click: () => { this.select(this.rows - 1); this.act(); } });
  }
}
