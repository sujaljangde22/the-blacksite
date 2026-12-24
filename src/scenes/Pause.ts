// Pause. The picture stays up on the right, darkened; the choices hang on their cable at the left.
import { ROOM_NAMES } from '../content/zones';
import { clock, ease, FONT, Menu, Overlay, wrap, type MenuItem, type Press } from '../ui/kit';
import { wall } from '../ui/wall';

export class Pause extends Overlay {
  private menu!: Menu;
  private asking: null | 'restart' | 'quit' = null;
  constructor() { super('pause'); }

  protected open(): void {
    this.asking = null;
    this.menu = new Menu(this.main(), (id) => this.pick(id), (id) => this.sfx(id));
    this.sfx('uiOpen');
    this.app.audio.paused(true);
  }
  protected closed(): void { this.app.audio.paused(false); }
  private main(): MenuItem[] {
    return [{ id: 'resume', label: 'Resume' }, { id: 'restart', label: 'Restart from checkpoint' }, { id: 'settings', label: 'Settings' }, { id: 'quit', label: 'Main menu' }];
  }
  private pick(id: string): void {
    if (id === 'resume') { this.close(); return; }
    this.sfx(id === 'no' ? 'uiBack' : 'uiSelect');
    if (id === 'settings') { this.scene.launch('settings', { back: 'pause' }); this.scene.bringToTop('settings'); this.scene.pause(); return; }
    if (id === 'restart' || id === 'quit') {
      this.asking = id;
      this.menu.set([{ id: 'no', label: 'Go back' }, { id: 'yes', label: id === 'restart' ? 'Restart' : 'Leave' }]);
      return;
    }
    if (id === 'no') { const from = this.asking === 'restart' ? 1 : 3; this.asking = null; this.menu.set(this.main(), from); return; }
    if (this.asking === 'restart') this.ui.restartCheckpoint(); else this.app.toTitle();
  }
  protected press(k: Press): void {
    if (k === 'back' || k === 'pause') { if (this.asking) this.pick('no'); else this.close(); return; }
    this.menu.press(k);
  }
  protected draw(dt: number): void {
    const p = this.p, inn = ease(this.t * 7);
    p.dither(0, 0, 480, 270, 'ink', 7 * inn);
    const slide = Math.round((1 - inn) * -170);
    p.ctx.save(); p.ctx.translate(slide, 0);
    wall(p, 168);
    p.text(24, 34, 'PAUSED', 'bone', { font: FONT.big });
    const s = this.ui.state;
    p.text(24, 66, `${ROOM_NAMES[s.room]}, ${clock(s.stats.time)}`, 'mist');
    let y = 100;
    if (this.asking) y = p.lines(24, 92, wrap('Anything since the last checkpoint is lost.', 128), 'bone', 11) + 14;
    this.menu.draw(this, p, 24, y, 140, dt);
    if (!this.asking) {
      p.text(24, 206, 'Now', 'haze').toString();
      p.rect(24, 216, 126, 1, 'slate');
      p.lines(24, 222, wrap(this.ui.hud().objective, 128), 'frost', 11);
    }
    p.ctx.restore();
  }
}
