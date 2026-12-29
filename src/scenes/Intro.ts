// The first seconds of a new game: two lines on black, then a failing lamp finds the gurney you wake up on.
import type { SceneData } from '../contracts';
import { clamp, easeInOut, Overlay } from '../ui/kit';
import { textWidth } from '../ui/paint';

const LINES = ['The reactor went down nineteen days ago.', 'Everyone who could leave has left.'];
/** When each line arrives, when they go, and when the lamp starts to catch. */
const AT = { lines: [0.7, 2.9], gone: 5.3, lamp: 5.9, steady: 6.75, clear: 8 };
/** The lamp catches three times before it holds: on, off, on, off, on. */
const STRIKES: [number, number][] = [[0, 0.06], [0.24, 0.36], [0.5, 0.56]];

export class Intro extends Overlay {
  private x = 0;
  private y = 0;
  private struck = 0;
  constructor() { super('intro'); }
  protected open(d: SceneData['intro']): void { this.x = Math.round(d.x); this.y = Math.round(d.y); this.struck = 0; }
  /** The first key goes to the lamp, the next one straight to the game. */
  protected press(): void { if (this.t < AT.lamp) this.t = AT.lamp; else if (this.t > AT.lamp + 0.25) this.close(null); }
  protected clickAway(): void { this.press(); }

  protected draw(): void {
    const p = this.p, t = this.t, lamp = t - AT.lamp, calm = this.app.settings.reducedFlash;
    if (t >= AT.clear) { this.close(null); return; }
    p.rect(0, 0, 480, 270, 'ink');
    LINES.forEach((text, i) => {
      const inn = clamp((t - AT.lines[i]) / 0.5), out = clamp((AT.gone + i * 0.12 - t) / 0.35);
      p.dissolve(Math.min(inn, out), () => { p.text(Math.floor((480 - textWidth(text)) / 2), 120 + i * 15, text, i ? 'bone' : 'frost'); });
    });
    if (lamp < 0) return;
    const holding = t >= AT.steady;
    const on = holding || (calm ? lamp > 0.5 : STRIKES.some(([a, b]) => lamp >= a && lamp < b));
    const due = (calm ? 0 : STRIKES.filter(([a]) => lamp >= a).length) + (holding ? 1 : 0);
    if (due > this.struck) { this.struck = due; this.sfx(holding ? 'feedOn' : 'tileTurn', { gain: holding ? 0.7 : 0.35, rate: 0.8 + due * 0.08 }); }
    if (!on) return;
    // The dark draws back from the lamp in broad dithered steps, as the game's own light does.
    const open = holding ? easeInOut((t - AT.steady) / (AT.clear - AT.steady)) : 0;
    this.hole(46 + open * 420);
  }
  private hole(r: number): void {
    const p = this.p, was = p.ctx.globalCompositeOperation;
    p.ctx.globalCompositeOperation = 'destination-out';
    const rings: [number, number][] = [[1, 3], [0.9, 7], [0.8, 11], [0.7, 16]];
    for (const [k, level] of rings) {
      const rr = r * k;
      for (let y = Math.max(0, Math.ceil(this.y - rr)); y < Math.min(270, this.y + rr); y++) {
        const w = Math.sqrt(rr * rr - (y - this.y) ** 2);
        p.dither(this.x - w, y, w * 2, 1, 'ink', level);
      }
    }
    p.ctx.globalCompositeOperation = was;
  }
}
