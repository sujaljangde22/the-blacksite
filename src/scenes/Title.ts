// Title. Nine letters for nine zones: one cable runs through the slice in the lettering, every letter strikes at
// once, the supply cannot hold them, and it trips to what three feeds can carry. From then on the feeds keep
// moving, one every four seconds. The right of the sheet is left clear for the live view behind.
import type { ColorName } from '../art/palette';
import { ROOM_NAMES } from '../content/zones';
import { faceOf } from '../ui/font';
import { clock, ease, easeInOut, FONT, Menu, PULSE, Screen, type MenuItem, type Press } from '../ui/kit';
import { grain, textWidth, wrap } from '../ui/paint';
import { wall } from '../ui/wall';

const WORD = 'BLACKSITE';
const X = 24, Y = 58;
const LINE = Y + faceOf(FONT.title).slice!.y + 1;
/** Seconds into the assembly. */
const AT = { cable: 0.1, strike: 0.75, trip: 2.35, settle: 2.75, menu: 3.0 };
/** Order the letters strike in, and the three that hold. */
const ORDER = [4, 0, 7, 2, 8, 5, 1, 3, 6];
const HOLD = [0, 4, 7];

export class Title extends Screen {
  /** The gate is only needed once per visit: it exists so the browser will allow sound. */
  private static woken = false;
  private gate = true;
  private t0 = 0;
  private menu!: Menu;
  private asking = false;
  private feeds: { from: number; to: number; t: number }[] = [];
  private beats = 0;
  private struck = 0;
  private tripped = false;
  private xs: number[] = [];

  constructor() { super('title'); }
  protected open(): void {
    this.gate = !Title.woken; this.asking = false; this.t0 = 0; this.struck = 0; this.tripped = false; this.beats = 0;
    this.feeds = HOLD.map((i) => ({ from: i, to: i, t: 1 }));
    this.menu = new Menu(this.main(), (id) => this.pick(id), (id) => this.sfx(id));
    this.xs = [];
    for (let i = 0; i < WORD.length; i++) this.xs.push(X + (i ? textWidth(WORD.slice(0, i + 1), FONT.title) - faceOf(FONT.title).glyphs.get(WORD[i])!.w : 0));
    if (!this.gate) { this.app.audio.music('title'); this.t0 = -AT.trip + 0.2; this.struck = 9; }
    // Coming back from Settings: skip straight to the menu in the state it was left.
    this.events.on('resume', this.refresh, this);
  }
  protected closed(): void { this.events.off('resume', this.refresh, this); }
  private refresh(): void { this.over = null; }
  private main(): MenuItem[] {
    const s = this.app.save();
    const list: MenuItem[] = [{ id: 'new', label: 'New game' }, { id: 'settings', label: 'Settings' }];
    if (s) list.unshift({ id: 'continue', label: 'Continue', note: `${ROOM_NAMES[s.room]}, ${clock(s.time)} played` });
    return list;
  }
  private get age(): number { return this.t - this.t0; }
  private get ready(): boolean { return !this.gate && this.age >= AT.menu; }

  private wake(): void {
    this.gate = false; Title.woken = true; this.t0 = this.t;
    this.app.audio.unlock();
    this.app.audio.music('title');
    this.sfx('panelOpen');
  }
  protected raw(e: KeyboardEvent): boolean {
    if (this.ready) return false;
    if (!e.repeat) this.hurry();
    return true;
  }
  protected clickAway(): void { if (!this.ready) this.hurry(); }
  private hurry(): void { if (this.gate) this.wake(); else { this.t0 = this.t - AT.menu; this.struck = 9; this.tripped = true; } }

  private pick(id: string): void {
    this.sfx(id === 'keep' ? 'uiBack' : 'uiSelect');
    if (id === 'continue') this.app.continueGame();
    else if (id === 'settings') { this.scene.launch('settings', { back: 'title' }); this.scene.bringToTop('settings'); this.scene.pause(); }
    else if (id === 'new' && this.app.save()) { this.asking = true; this.menu.set([{ id: 'keep', label: 'Keep it' }, { id: 'fresh', label: 'Start again' }]); }
    else if (id === 'keep') { this.asking = false; this.menu.set(this.main(), 1); }
    else this.app.newGame();
  }
  protected press(k: Press): void {
    if (k === 'back' && this.asking) { this.pick('keep'); return; }
    this.menu.press(k);
  }

  // ---------------------------------------------------------------- drawing
  protected draw(dt: number): void {
    const p = this.p;
    wall(p, 196, 3);
    if (this.gate) { this.waiting(); return; }
    const a = this.age;
    this.cable(a);
    this.word(a, dt);
    if (a >= AT.menu) this.choices(dt, ease((a - AT.menu) * 3));
  }
  private waiting(): void {
    const p = this.p;
    // The cable, unplugged: its end hangs just short of the socket.
    p.rect(0, LINE, X - 6, 1, 'steel');
    const on = this.t % 2 < 1.4;
    p.rect(X - 8, LINE - 3, 5, 7, 'steel').rect(X - 3, LINE - 2, 3, 1, 'haze').rect(X - 3, LINE + 2, 3, 1, 'haze');
    p.rect(X + 6, LINE - 4, 3, 9, 'slate').rect(X + 9, LINE - 1, 116, 1, 'navy');
    if (on) p.text(X + 6, LINE + 16, 'Press any key', 'bone');
    p.text(X + 6, LINE + 32, 'Best with sound', 'steel');
    this.hot('gate', 0, 0, 480, 270, { click: () => this.hurry() });
  }
  /** Runs in from the left, through every letter, then down to the menu. */
  private cable(a: number): void {
    const p = this.p, end = this.xs[8] + 20;
    const head = Math.round(ease((a - 0) / (AT.strike + 0.1)) * (end + 6));
    p.rect(0, LINE, Math.min(head, end), 1, 'steel');
    if (head < end) p.rect(Math.max(0, head - 14), LINE, 14, 1, 'frost').rect(head - 3, LINE - 1, 4, 3, 'white');
    if (a > AT.settle) {
      const drop = Math.round(ease((a - AT.settle) * 3) * (this.top - LINE - 4));
      p.rect(end, LINE, 1, 9, 'steel').rect(X + 2, LINE + 24, 1, Math.max(0, drop - 20), 'slate');
    }
  }
  private get top(): number { return 148; }

  /** 0 off, 1 struggling, 2 dim, 3 lit, 4 overdriven. */
  private level(i: number, a: number): number {
    if (a < AT.strike) return 0;
    if (a < AT.trip) {
      const s = a - AT.strike - ORDER.indexOf(i) * 0.12;
      if (s < 0) return 0;
      if (s < 0.32) return grain(Math.floor(s * 28), i, 6) > 0.5 ? 3 : 1; // a tube catching
      return a > AT.trip - 0.35 && !this.app.settings.reducedFlash ? (Math.floor(a * 30) % 2 ? 4 : 3) : 3;
    }
    if (a < AT.settle) return 0;
    const f = this.feeds.find((q) => q.to === i && q.t >= 1);
    if (f) return 3;
    return a - AT.settle < 0.15 ? 1 : 2;
  }
  private word(a: number, dt: number): void {
    const p = this.p, calm = this.app.settings.reducedFlash;
    // Sounds for the assembly
    while (this.struck < 9 && a > AT.strike + this.struck * 0.12) { this.sfx('feedOn', { gain: 0.5, rate: 0.85 + this.struck * 0.04 }); this.struck++; }
    if (!this.tripped && a > AT.trip) { this.tripped = true; this.sfx('blackout', { gain: 0.7 }); }
    const the = a < AT.strike ? 'slate' : a >= AT.trip && a < AT.settle ? 'slate' : 'mist';
    if (a > AT.cable + 0.2) p.text(X, Y - 22, 'THE', the, { font: FONT.head });

    // After it settles, one feed moves on every beat.
    if (a > AT.menu + 1) {
      const beat = Math.floor((a - AT.menu - 1) / PULSE);
      if (beat >= this.beats) {
        this.beats = beat + 1;
        const f = this.feeds[beat % 3], free = [...WORD].map((_, i) => i).filter((i) => !this.feeds.some((q) => q.to === i));
        f.from = f.to; f.to = free[Math.floor(grain(beat, 3, 12) * free.length)]; f.t = 0;
      }
    }
    for (const f of this.feeds) f.t = Math.min(1, f.t + dt / 0.55);

    const face = faceOf(FONT.title), beat = (a % PULSE) / PULSE;
    [...WORD].forEach((ch, i) => {
      const g = face.glyphs.get(ch)!, x = this.xs[i], n = this.level(i, a);
      if (a < ((x + 6) / 190) * AT.strike * 0.8) return; // the sheet shows up as the cable passes it
      const c: ColorName = n >= 4 ? 'white' : n === 3 ? (!calm && beat > 0.46 && beat < 0.54 ? 'frost' : 'bone') : n === 2 ? 'steel' : n === 1 ? 'haze' : 'navy';
      p.text(x, Y, ch, c, { font: FONT.title });
      if (n >= 3) {
        // Light falls on the wall under a lit letter in two hard steps.
        p.dither(x - 1, Y + 38, g.w + 2, 2, 'slate', 11).dither(x, Y + 40, g.w, 3, 'slate', 5);
        p.rect(x, LINE, g.w, 1, 'white');
      } else if (n === 2) p.rect(x + 1, Y + 38, g.w - 2, 1, 'coal');
    });
    // Feeds on the move travel along the cable, inside the letters.
    if (a > AT.settle) for (const f of this.feeds) if (f.t < 1) {
      const cx = (i: number) => this.xs[i] + (face.glyphs.get(WORD[i])!.w >> 1);
      const at = Math.round(cx(f.from) + (cx(f.to) - cx(f.from)) * easeInOut(f.t));
      p.rect(at - 4, LINE - 1, 9, 3, 'white').rect(at - 6, LINE, 13, 1, 'frost');
    }
    // Sparks where it trips.
    const s = a - AT.trip;
    if (s > 0 && s < 0.45 && !calm) for (let i = 0; i < 22; i++) {
      const vx = (grain(i, 1, 2) - 0.5) * 150, vy = -grain(i, 2, 2) * 90, x0 = this.xs[ORDER[i % 9]] + 6;
      p.px(x0 + vx * s, LINE + vy * s + 260 * s * s, s < 0.15 ? 'white' : s < 0.3 ? 'frost' : 'haze');
    }
  }
  private choices(dt: number, shown: number): void {
    const p = this.p;
    let y = this.top;
    if (this.asking) {
      const s = this.app.save();
      p.lines(X, 122, wrap(s ? `This replaces your save: ${ROOM_NAMES[s.room]}, ${clock(s.time)} played.` : 'This replaces your save.', 140), 'bone', 11);
      y = this.top + 6;
    }
    this.menu.draw(this, p, X, y, 150, dt, shown);
  }
}
