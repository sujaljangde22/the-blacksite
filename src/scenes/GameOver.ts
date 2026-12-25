// Time ran out: the lift doors close and the light goes with them.
import type { ColorName } from '../art/palette';
import { clamp, ease, FONT, Menu, Overlay, type Press } from '../ui/kit';
import { grain, wrap } from '../ui/paint';
import { wall } from '../ui/wall';

const SHUT = 1.15;

export class GameOver extends Overlay {
  private menu!: Menu;
  private hit = false;
  constructor() { super('gameover'); }
  protected open(): void {
    this.hit = false;
    this.menu = new Menu([{ id: 'retry', label: 'Retry the escape', note: 'With the full time again' }, { id: 'quit', label: 'Main menu' }], (id) => {
      this.sfx('uiSelect');
      if (id === 'retry') this.ui.restartCheckpoint(); else this.app.toTitle();
    }, (id) => this.sfx(id));
  }
  private get ready(): boolean { return this.t > SHUT + 0.55; }
  protected raw(e: KeyboardEvent): boolean { if (this.ready) return false; if (!e.repeat && this.t > 0.3) this.t = SHUT + 0.6; return true; }
  protected press(k: Press): void { this.menu.press(k); }

  protected draw(dt: number): void {
    const p = this.p;
    p.rect(0, 0, 480, 270, 'ink');
    const k = clamp(this.t / SHUT) ** 2.2, shut = k >= 1;
    if (shut && !this.hit) { this.hit = true; this.sfx('shutter'); }
    const kick = shut && this.app.settings.shake ? Math.round(Math.exp(-(this.t - SHUT) * 12) * 3 * Math.cos((this.t - SHUT) * 60)) : 0;
    this.lift(k, kick);
    wall(p, 190, 5);
    if (this.t < SHUT + 0.25) return;
    const inn = ease((this.t - SHUT - 0.25) * 3);
    p.dissolve(inn, () => {
      p.text(24, 58, 'SEALED', 'bone', { font: FONT.title });
      p.lines(24, 108, wrap('Time ran out. The lift has closed and will not open again.', 146), 'frost', 11);
    });
    if (this.ready) this.menu.draw(this, p, 24, 160, 150, dt, ease((this.t - SHUT - 0.55) * 3));
  }

  /** Lit from inside until the doors meet. After that the only light left is the stopped clock over them. */
  private lift(k: number, kick: number): void {
    const p = this.p, cx = 336, floor = 214, top = 58, half = 52;
    const gap = Math.round((1 - k) * half), dark = k >= 1;
    const steel: ColorName = dark ? 'coal' : 'iron1', inset: ColorName = dark ? 'black' : 'iron0', shine: ColorName = dark ? 'navy' : 'iron2', frame: ColorName = dark ? 'black' : 'iron0', rim: ColorName = dark ? 'coal' : 'iron1';
    // Bare concrete, form-tie holes, a tide line.
    p.rect(170, 0, 310, floor, dark ? 'ink' : 'black');
    for (let y = 12; y < floor; y += 40) for (let x = 190; x < 480; x += 52) p.rect(x, y, 2, 2, dark ? 'black' : 'ink').px(x, y + 2, dark ? 'black' : 'coal');
    for (let y = 32; y < floor; y += 40) p.rect(170, y, 310, 1, dark ? 'black' : 'ink');
    if (!dark) p.dither(170, floor - 26, 310, 26, 'ink', 5);
    p.rect(170, floor, 310, 56, 'ink');
    // Light from inside, across the floor, narrowing with the gap.
    if (gap > 0) {
      for (let y = 0; y < 50; y++) { const s = gap + Math.round(y * 0.9 * (gap / half)); p.rect(cx - s, floor + y, s * 2, 1, y < 10 ? 'haze' : y < 24 ? 'steel' : 'slate'); }
      p.dither(cx - gap - 12, floor + 8, gap * 2 + 24, 4, 'steel', 8).dither(cx - gap - 22, floor + 22, gap * 2 + 44, 4, 'slate', 8);
    }
    // Frame
    p.rect(cx - half - 12, top - 22, half * 2 + 24, floor - top + 22, 'ink').rect(cx - half - 11, top - 21, half * 2 + 22, floor - top + 21, frame).rect(cx - half - 11, top - 21, half * 2 + 22, 1, rim).rect(cx - half - 11, top - 20, 1, floor - top + 20, rim);
    p.rect(cx - half - 1, top - 1, half * 2 + 2, floor - top + 1, 'ink');
    // The car behind
    if (gap > 0) {
      p.rect(cx - half, top, half * 2, floor - top, 'frost').rect(cx - half, top, half * 2, 14, 'white').rect(cx - 30, top + 14, 1, floor - top - 14, 'mist').rect(cx + 30, top + 14, 1, floor - top - 14, 'mist').rect(cx - half, floor - 52, half * 2, 3, 'haze').dither(cx - half, floor - 30, half * 2, 30, 'mist', 8);
    }
    // Leaves
    for (const s of [-1, 1]) {
      const x = s < 0 ? cx - gap - half : cx + gap, ox = Math.max(cx - half, x), vis = s < 0 ? x + half - ox : cx + half - x;
      if (vis <= 0) continue;
      p.clip(ox, top, vis, floor - top, () => {
        p.rect(x, top, half, floor - top, steel);
        p.rect(x + 8, top + 12, half - 16, 58, inset).rect(x + 8, top + 12, half - 16, 1, 'ink').rect(x + 8, top + 69, half - 16, 1, shine);
        p.rect(x + 8, top + 82, half - 16, 60, inset).rect(x + 8, top + 82, half - 16, 1, 'ink').rect(x + 8, top + 141, half - 16, 1, shine);
        for (let i = 0; i < 16; i++) p.rect(x + 4 + Math.floor(grain(i, 1, s + 4) * (half - 14)), top + 4 + Math.floor(grain(i, 2, s + 4) * (floor - top - 8)), 1, 3 + Math.floor(grain(i, 3, s + 4) * 9), dark ? 'black' : 'coal');
        const edge = s < 0 ? x + half - 3 : x;
        p.rect(edge, top, 3, floor - top, 'ink').rect(s < 0 ? x + half - 4 : x + 3, top, 1, floor - top, gap > 0 ? 'mist' : shine);
      });
    }
    // Call button, dead.
    p.rect(cx + half + 24, 146, 12, 20, inset).rect(cx + half + 24, 146, 12, 1, rim).rect(cx + half + 28, 153, 4, 4, dark ? 'ink' : 'frost');
    // Sign over the doors: the clock, stopped.
    const on = !dark || this.app.settings.reducedFlash || (this.t - SHUT) % 1.6 < 1.1;
    p.rect(cx - 27, top - 18 + kick, 54, 15, 'ink').rect(cx - 26, top - 17 + kick, 52, 13, 'black');
    p.text(cx, top - 14 + kick, '0:00', on ? 'red2' : 'red1', { align: 'center' });
    // Its red falls down the doors in worn steps.
    if (dark && on) for (let i = 0; i < 5; i++) p.dither(cx - 26 - i * 6, top + i * 7, 52 + i * 12, 7, 'red1', 6 - i);
  }
}
