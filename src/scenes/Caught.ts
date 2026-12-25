// CONTAINED. Two shutters slam across the picture; the word is stencilled over both, so it only reads once they
// meet. Holds for a moment, says what saw you, and puts you back at the checkpoint.
import type { SceneData } from '../contracts';
import { faceOf } from '../ui/font';
import { clamp, easeIn, FONT, Screen } from '../ui/kit';
import { grain, Paint, textWidth } from '../ui/paint';

const WORD = 'CONTAINED';
const SLAM = 0.13;
/** With the grab before it and the curtain after it, the whole interruption stays under two seconds, and any key skips it. */
const HOLD = 1.25;

export class Caught extends Screen {
  private by = '';
  private zone = '';
  private hit = false;
  private sent = false;
  constructor() { super('caught'); }
  protected open(d: SceneData['caught']): void { this.by = d.by; this.zone = d.zone; this.hit = false; this.sent = false; }
  protected press(): void { if (this.t > 0.4) this.back(); }
  protected clickAway(): void { this.press(); }
  private back(): void { if (this.sent) return; this.sent = true; this.ui.restartCheckpoint(); }

  protected draw(): void {
    const p = this.p, face = faceOf(FONT.poster);
    const k = easeIn(this.t / SLAM), shut = this.t >= SLAM;
    if (shut && !this.hit) { this.hit = true; this.sfx('shutter'); }
    if (this.t > HOLD) this.back();
    const seam = 128, gone = Math.round((1 - k) * 142);
    // The knock when they meet.
    const kick = shut && this.app.settings.shake ? Math.round(Math.exp(-(this.t - SLAM) * 16) * 5 * Math.cos((this.t - SLAM) * 70)) : 0;
    const w = textWidth(WORD, FONT.poster), x = Math.floor((480 - w) / 2), y = seam - face.slice!.y - 3;

    this.half(p, 0, -gone + kick, seam - 3, true);
    p.clip(0, 0, 480, Math.max(0, seam - 3 - gone + kick), () => this.word(p, x, y - gone + kick));
    this.half(p, seam + 3 + gone + kick, gone + kick, 270 - seam + 6, false);
    p.clip(0, seam + 3 + gone + kick, 480, 270, () => { this.word(p, x, y + gone + kick); this.lines(p, gone + kick); });

    // The gap, and what is left of the light in it.
    if (shut) {
      const s = this.t - SLAM;
      p.rect(0, seam - 3 + kick, 480, 6, 'ink');
      const reach = Math.round(240 * clamp(1 - s * 1.6));
      if (reach > 0) p.rect(240 - reach, seam - 1 + kick, reach * 2, 2, s < 0.08 ? 'white' : 'red3');
      p.dither(0, seam - 1 + kick, 480, 2, 'red1', 8);
      // Dust knocked out of the runners.
      for (let i = 0; i < 46; i++) {
        const u = s * (1 + grain(i, 1, 2)), px = grain(i, 2, 2) * 480 + (grain(i, 3, 2) - 0.5) * 60 * u, up = grain(i, 4, 2) > 0.5 ? -1 : 1;
        const py = seam + up * (4 + 40 * u * grain(i, 5, 2)) + 60 * u * u;
        if (u < 0.7) p.px(px, py + kick, u < 0.25 ? 'iron3' : 'iron2');
      }
    }
  }
  /** One shutter: ribbed steel with a heavy lip where it meets the other. */
  private half(p: Paint, top: number, off: number, h: number, upper: boolean): void {
    const y0 = upper ? off : top;
    p.rect(0, y0, 480, h, 'coal');
    for (let i = 0; i * 18 < h; i++) {
      const y = upper ? y0 + h - 12 - i * 18 : y0 + 11 + i * 18;
      p.rect(0, y, 480, 1, 'ink').rect(0, y + 1, 480, 1, 'navy');
    }
    const lip = upper ? y0 + h - 5 : y0;
    p.rect(0, lip, 480, 5, 'iron0').rect(0, upper ? lip : lip + 4, 480, 1, 'iron1');
    for (let x = 14; x < 480; x += 56) p.rect(x, lip + 1, 3, 3, 'ink').rect(x, lip + 1, 2, 2, 'iron2');
  }
  /** Sprayed through a stencil, so it is thin in places and has run in others. */
  private word(p: Paint, x: number, y: number): void {
    p.text(x, y, WORD, 'red2', { font: FONT.poster });
    for (let i = 0; i < 150; i++) p.rect(x + Math.floor(grain(i, 6, 1) * 390), y + Math.floor(grain(i, 7, 1) * 88), 1 + Math.floor(grain(i, 8, 1) * 5), 1, 'coal');
    for (let i = 0; i < 60; i++) p.rect(x + Math.floor(grain(i, 9, 1) * 390), y + Math.floor(grain(i, 10, 1) * 88), 2, 1, 'red1');
  }
  private lines(p: Paint, off: number): void {
    const y = 192 + off, x = 48;
    p.text(x, y, 'Seen by', 'haze'); p.text(x + 46, y, this.by, 'bone');
    p.text(x, y + 13, 'In the', 'haze'); p.text(x + 46, y + 13, this.zone, 'bone');
    p.text(432, y + 13, 'Back to the last checkpoint', 'haze', { align: 'right' });
  }
}
