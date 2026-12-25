// The two endings: a short scene with a few lines over it, then the results on a paper form.
import type { SceneData } from '../contracts';
import { LOGS } from '../content/logs';
import { barcode, clamp, clock, ease, FONT, Menu, paper, Screen, type Press } from '../ui/kit';
import { grain, wrap } from '../ui/paint';
import { surfaceScene, blackoutScene, type Reel } from '../ui/reels';

/** Paper form: where it sits. */
const F = { x: 118, y: 18, w: 244, h: 234 };

export class Ending extends Screen {
  private d!: SceneData['ending'];
  private reel!: Reel;
  /** When the form came up, or -1 while the scene plays. */
  private formAt = -1;
  private menu!: Menu;
  private stamped = false;
  private named = false;

  constructor() { super('ending'); }
  protected open(d: SceneData['ending']): void {
    this.d = d; this.formAt = -1; this.stamped = false;
    this.named = (this.ui?.state?.logs ?? []).includes('log09');
    this.reel = d.ending === 'surface' ? surfaceScene() : blackoutScene(this.named);
    this.menu = new Menu([{ id: 'quit', label: 'Main menu' }], () => { this.sfx('uiSelect'); this.app.toTitle(); }, (id) => this.sfx(id));
  }
  protected raw(e: KeyboardEvent): boolean {
    if (this.formAt >= 0) return false;
    if (!e.repeat && this.t > 0.6) this.skip();
    return true;
  }
  protected clickAway(): void { if (this.formAt < 0 && this.t > 0.6) this.skip(); }
  /** Moves on to the next line, or to the form after the last one. */
  private skip(): void {
    const next = this.reel.lines.find((l) => l.at > this.t + 0.05);
    if (next) this.t = next.at; else this.t = this.reel.length;
  }
  protected press(k: Press): void { if (this.t > this.formAt + 0.9) this.menu.press(k); }

  protected draw(dt: number): void {
    const p = this.p;
    if (this.formAt < 0) {
      if (this.t >= this.reel.length) { this.formAt = this.t; this.sfx('uiOpen'); }
      this.reel.draw(p, this.t, dt, (id, o) => this.sfx(id, o), this.app.settings.reducedFlash);
      // Black bars, so the words always have somewhere quiet to sit.
      p.rect(0, 0, 480, 22, 'ink').rect(0, 246, 480, 24, 'ink');
      const i = this.reel.lines.filter((l) => this.t >= l.at).length - 1;
      if (i >= 0) this.say(i);
      return;
    }
    this.reel.draw(p, this.t, dt, () => { /* quiet under the form */ }, this.app.settings.reducedFlash);
    p.rect(0, 0, 480, 22, 'ink').rect(0, 246, 480, 24, 'ink');
    p.dither(0, 0, 480, 270, 'ink', 12 * clamp((this.t - this.formAt) * 3));
    this.form(this.t - this.formAt);
  }
  private say(i: number): void {
    const p = this.p, l = this.reel.lines[i], age = this.t - l.at, left = l.at + l.hold - this.t;
    p.dissolve(Math.min(clamp(age * 3), clamp(left * 2.5)), () => { p.text(240, this.reel.textY, l.text, 'bone', { align: 'center' }); });
  }

  private form(a: number): void {
    const p = this.p, { x, w } = F, y = F.y + Math.round((1 - ease(a * 2.2)) * 260);
    const d = this.d;
    paper(p, x, y, w, F.h, 4);
    // Punched margin and the line it tears along.
    for (let i = 0; i < 19; i++) p.rect(x + 6, y + 8 + i * 12, 4, 4, 'ink').rect(x + 6, y + 11 + i * 12, 4, 1, 'iron3');
    for (let i = 2; i < F.h - 2; i += 4) p.rect(x + 16, y + i, 1, 2, 'iron3');
    const lx = x + 28, rx = x + w - 14;
    p.text(lx, y + 12, 'RELEASE FORM', 'ink', { font: FONT.head });
    p.rect(lx, y + 31, rx - lx, 2, 'ink');
    barcode(p, rx - 40, y + 13, 40, 12, 'ink', 11);
    const rows: [string, string][] = [
      ['Patient', this.named ? 'Mara Teale' : '11'],
      ['Left by', d.ending === 'surface' ? 'The lift' : 'The ladder'],
      ['Time taken', clock(d.time)],
      ['Times spotted', String(d.spotted)],
      ['Times caught', String(d.caught)],
      ['Logs found', `${d.logs} of ${LOGS.length}`],
    ];
    rows.forEach(([k, v], i) => {
      const ry = y + 44 + i * 17, on = a > 0.7 + i * 0.13;
      p.text(lx, ry, k, 'iron2');
      p.dots(lx + 78, ry + 8, rx - lx - 78, 'iron3', 2);
      if (on) p.text(lx + 80, ry - 1, v, 'ink');
    });
    const other = d.ending === 'surface' ? 'Another way out: read eight logs, call the lift, then use the lobby panel.' : 'Another way out: when the lift comes, step in.';
    if (a > 1.7) p.lines(lx, y + 152, wrap(other, 118), 'iron2', 10);
    // The stamp comes down last.
    const s = a - 1.75;
    if (s > 0) {
      if (!this.stamped) { this.stamped = true; this.sfx('boltLand', { gain: 0.8, rate: 0.6 }); }
      this.stamp(x + 156, y + 146 - Math.round((1 - clamp(s * 12)) * 8));
    }
    if (a > 0.9) {
      p.rect(lx, y + F.h - 34, rx - lx, 1, 'ink');
      this.button(lx, y + F.h - 25);
    }
  }
  private stamp(x: number, y: number): void {
    const p = this.p, up = this.d.ending === 'surface', c = up ? 'teal1' : 'slate';
    const words = up ? ['LET', 'OUT'] : ['ALL', 'DARK'];
    p.frame(x, y, 68, 46, c).frame(x + 1, y + 1, 66, 44, c).frame(x + 4, y + 4, 60, 38, c);
    words.forEach((t, i) => p.text(x + 34, y + 7 + i * 17, t, c, { font: FONT.head, align: 'center' }));
    for (let i = 0; i < 90; i++) p.rect(x + Math.floor(grain(i, 1, 21) * 68), y + Math.floor(grain(i, 2, 21) * 46), 1 + Math.floor(grain(i, 3, 21) * 3), 1, 'bone');
  }
  private button(x: number, y: number): void {
    const p = this.p;
    p.rect(x, y, 78, 15, 'ink').rect(x + 1, y + 1, 76, 13, 'teal1');
    p.text(x + 39, y + 4, 'Main menu', 'white', { align: 'center' });
    this.hot('menu:quit', x, y, 78, 15, { click: () => this.menu.press('ok') });
  }
}
