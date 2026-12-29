// Settings, laid out as one printed form: sound, picture and play on the left, keys on the right.
import type { SceneData } from '../contracts';
import type { ColorName } from '../art/palette';
import { ACTION_NAMES, ACTIONS, DEFAULTS, keyLabel, type Action, type Settings } from '../core/settings';
import { capWidth, ease, FONT, keycap, punchSlider, registration, Screen, twoWay, type Press } from '../ui/kit';
import { textWidth } from '../ui/paint';

type Volume = 'master' | 'music' | 'effects';
type Flag = 'fullscreen' | 'shake' | 'reducedFlash';
type Row =
  | { kind: 'volume'; id: Volume; label: string } | { kind: 'flag'; id: Flag; label: string } | { kind: 'senses'; label: string }
  | { kind: 'key'; id: Action; label: string } | { kind: 'reset'; label: string } | { kind: 'back'; label: string };
const LEFT: Row[] = [
  { kind: 'volume', id: 'master', label: 'Overall volume' }, { kind: 'volume', id: 'music', label: 'Music' }, { kind: 'volume', id: 'effects', label: 'Effects' },
  { kind: 'flag', id: 'fullscreen', label: 'Fullscreen' }, { kind: 'flag', id: 'shake', label: 'Screen shake' }, { kind: 'flag', id: 'reducedFlash', label: 'Reduced flashing' },
  { kind: 'senses', label: 'Drone senses' }, { kind: 'back', label: 'Done' },
];
const RIGHT: Row[] = [...ACTIONS.map((id): Row => ({ kind: 'key', id, label: ACTION_NAMES[id] })), { kind: 'reset', label: 'Put the keys back to normal' }];
const NOTES: Partial<Record<string, string>> = {
  shake: 'Shakes the picture on heavy impacts.', reducedFlash: 'Steadies the alarm lights and flicker.',
  standard: 'Drones notice you at full speed.', relaxed: 'Drones notice you more slowly, and the escape has an extra minute.',
};
/** Rows of each column, matched by height so left and right lead somewhere sensible. */
const LY = [68, 84, 100, 130, 146, 162, 192, 243];
const RY = [...ACTIONS.map((_, i) => 68 + i * 15), 225];
/** Puts the fixed extra keys back beside the chosen ones, except where the player has given one of them a main job. */
function extras(keys: Settings['keys']): void {
  const main = new Set(ACTIONS.map((a) => keys[a][0]));
  for (const a of ACTIONS) keys[a] = [keys[a][0], ...DEFAULTS.keys[a].slice(1).filter((c) => !main.has(c))];
}
const LX = 28, LW = 200, RX = 256, RW = 196;

export class SettingsScene extends Screen {
  private back: SceneData['settings']['back'] = 'title';
  private col = 0;
  private row = 0;
  private waiting: Action | null = null;
  private message = '';
  private messageAt = -9;
  private s!: Settings;

  constructor() { super('settings'); }
  protected open(d: SceneData['settings']): void {
    this.back = d.back; this.col = 0; this.row = 0; this.waiting = null; this.message = ''; this.messageAt = -9;
    this.s = this.app.settings;
  }
  private get here(): Row { return (this.col ? RIGHT : LEFT)[this.row]; }
  private leave(): void {
    this.sfx('uiBack');
    this.app.saveSettings();
    this.scene.resume(this.back);
    this.scene.stop();
  }
  private say(m: string): void { this.message = m; this.messageAt = this.t; }
  private changed(): void {
    this.app.audio.volumes({ master: this.s.master, music: this.s.music, effects: this.s.effects });
    this.app.saveSettings();
  }
  private setVolume(id: Volume, v: number): void {
    const n = Math.min(1, Math.max(0, Math.round(v * 10) / 10));
    if (n === this.s[id]) return;
    this.s[id] = n; this.changed(); this.sfx('uiMove');
  }
  private setFlag(id: Flag, v: boolean): void {
    if (this.s[id] === v) return;
    this.s[id] = v; this.changed(); this.sfx('uiSelect');
    if (id === 'fullscreen') this.app.setFullscreen(v);
  }
  private setSenses(v: Settings['senses']): void { if (this.s.senses !== v) { this.s.senses = v; this.changed(); this.sfx('uiSelect'); } }
  private go(col: number, row: number): void { if (col !== this.col || row !== this.row) { this.col = col; this.row = row; this.sfx('uiMove'); } }

  protected get everyKey(): boolean { return this.waiting !== null; }
  /** A click anywhere keeps the old key. */
  private keep(): boolean { if (!this.waiting) return false; this.waiting = null; this.sfx('uiBack'); return true; }
  protected clickAway(): void { this.keep(); }
  protected raw(e: KeyboardEvent): boolean {
    if (!this.waiting) return false;
    e.preventDefault();
    if (e.repeat) return true;
    const a = this.waiting, code = e.code;
    if (code === 'Escape' && a !== 'pause') { this.waiting = null; this.sfx('uiBack'); return true; }
    if (!code || /^(Control|Meta|Alt|OS|F\d|CapsLock|ContextMenu|Enter|NumpadEnter)/.test(code)) { this.say(`${code ? keyLabel(code) : 'That key'} cannot be used. Try another.`); this.sfx('uiBack'); return true; }
    const s = this.s, taken = ACTIONS.find((b) => b !== a && s.keys[b].includes(code));
    if (taken && s.keys[taken][0] !== code) { this.say(`${keyLabel(code)} always means ${ACTION_NAMES[taken].toLowerCase()}. Try another.`); this.sfx('uiBack'); return true; }
    const old = s.keys[a][0];
    if (taken) { s.keys[taken][0] = old; this.say(`${ACTION_NAMES[taken]} is now ${keyLabel(old)}.`); }
    else this.say('');
    s.keys[a][0] = code;
    extras(s.keys);
    this.waiting = null; this.changed(); this.sfx('uiSelect');
    return true;
  }
  protected press(k: Press): void {
    if (k === 'back' || k === 'pause') { this.leave(); return; }
    const list = this.col ? RIGHT : LEFT, ys = this.col ? RY : LY, other = this.col ? LY : RY;
    // Both columns are one long list, so every row can be reached with up and down alone.
    if (k === 'up' || k === 'down') {
      const next = this.row + (k === 'up' ? -1 : 1);
      if (next < 0) this.go(1 - this.col, (this.col ? LEFT : RIGHT).length - 1); else if (next >= list.length) this.go(1 - this.col, 0); else this.go(this.col, next);
      return;
    }
    const r = this.here, cross = () => { const y = ys[this.row]; let best = 0; other.forEach((v, i) => { if (Math.abs(v - y) < Math.abs(other[best] - y)) best = i; }); this.go(1 - this.col, best); };
    if (k === 'left' || k === 'right') {
      const up = k === 'right';
      if (r.kind === 'volume') { if (up && this.s[r.id] >= 1) cross(); else this.setVolume(r.id, this.s[r.id] + (up ? 0.1 : -0.1)); }
      else if (r.kind === 'flag') { if (up && this.s[r.id]) cross(); else this.setFlag(r.id, up); }
      else if (r.kind === 'senses') { if (up && this.s.senses === 'relaxed') cross(); else this.setSenses(up ? 'relaxed' : 'standard'); }
      else if ((this.col === 0) === up) cross();
      return;
    }
    if (k === 'ok') this.act(r);
  }
  private act(r: Row): void {
    if (r.kind === 'flag') this.setFlag(r.id, !this.s[r.id]);
    else if (r.kind === 'senses') this.setSenses(this.s.senses === 'standard' ? 'relaxed' : 'standard');
    else if (r.kind === 'volume') this.setVolume(r.id, this.s[r.id] >= 1 ? 0 : this.s[r.id] + 0.1);
    else if (r.kind === 'back') this.leave();
    else if (r.kind === 'key') { this.waiting = r.id; this.say(''); this.sfx('uiSelect'); }
    else { this.s.keys = structuredClone(DEFAULTS.keys); this.changed(); this.sfx('uiSelect'); this.say('Keys are back to normal.'); }
  }

  protected draw(): void {
    const p = this.p;
    p.rect(0, 0, 480, 270, 'ink');
    registration(p, 10, 10, 460, 250, 'slate', 7);
    // Feed holes down both sides, as on printer paper.
    for (let y = 22; y < 256; y += 12) p.rect(3, y, 3, 3, 'coal').rect(474, y, 3, 3, 'coal');
    const run = ease(this.t * 4);
    p.text(LX, 18, 'SETTINGS', 'bone', { font: FONT.big });
    p.rect(LX, 48, Math.round((RX + RW - LX) * run), 1, 'steel');
    const head = (x: number, y: number, s: string) => p.text(x, y, s, 'haze');
    head(LX, 54, 'Sound'); head(LX, 116, 'Picture'); head(LX, 178, 'Play'); head(RX, 54, 'Keys');
    p.rect(241, 56, 1, Math.round(192 * run), 'coal');
    LEFT.forEach((r, i) => this.rowAt(r, 0, i, LX, LY[i], LW));
    RIGHT.forEach((r, i) => this.rowAt(r, 1, i, RX, RY[i], RW));
    // One line of explanation for the row in hand.
    const r = this.here;
    const note = this.waiting ? '' : r.kind === 'flag' ? NOTES[r.id] : r.kind === 'senses' ? NOTES[this.s.senses] : '';
    if (note) { const rows = note.length > 38 ? [note.slice(0, note.lastIndexOf(' ', 40)), note.slice(note.lastIndexOf(' ', 40) + 1)] : [note]; p.lines(LX, 210, rows, 'mist', 11); }
    if (this.message && this.t - this.messageAt < 3.5) p.text(RX, 243, this.message, 'bone');
    else if (this.col === 1) p.text(RX, 243, this.waiting ? (this.waiting === 'pause' ? 'Press the new key' : 'Press a key, or Esc to keep the old one') : r.kind === 'key' ? 'Enter, then the new key' : '', 'mist');
  }
  private rowAt(r: Row, col: number, i: number, x: number, y: number, w: number): void {
    const p = this.p, on = this.col === col && this.row === i;
    const c: ColorName = on ? 'glow' : 'frost';
    const end = p.text(x, y, r.label, c);
    if (on) p.rect(x - 9, y + 1, 4, 5, 'glow').rect(x - 5, y + 2, 2, 1, 'cyan').rect(x - 5, y + 4, 2, 1, 'cyan');
    this.hot(`row:${col}:${i}`, x - 10, y - 4, w + 12, 14, { enter: () => { if (!this.waiting) this.go(col, i); }, click: () => { if (!this.keep()) { this.go(col, i); this.act(r); } } });
    const leader = (to: number) => p.dots(end + 5, y + 5, to - end - 9, on ? 'cyan' : 'slate', 3);
    if (r.kind === 'volume') {
      const sx = x + w - 77; leader(sx);
      punchSlider(p, sx, y, this.s[r.id], on);
      const set = (px: number) => { if (this.keep()) return; this.col = col; this.row = i; this.setVolume(r.id, Math.ceil((px - sx + 2) / 8) / 10); };
      this.hot(`slide:${r.id}`, sx - 6, y - 4, 88, 14, { enter: () => { if (!this.waiting) this.go(col, i); }, click: set, drag: set });
    } else if (r.kind === 'flag' || r.kind === 'senses') {
      const words: [string, string] = r.kind === 'flag' ? ['Off', 'On'] : ['Standard', 'Relaxed'];
      const ww = textWidth(words[0]) + textWidth(words[1]) + 16, sx = x + w - ww; leader(sx);
      twoWay(p, sx, y, words, r.kind === 'flag' ? this.s[r.id] : this.s.senses === 'relaxed', on);
    } else if (r.kind === 'key') {
      const keys = this.s.keys[r.id], cap = keyLabel(keys[0]), cw = capWidth(cap), sx = x + w - 62;
      leader(sx);
      if (this.waiting === r.id) { p.rect(sx, y - 2, 30, 11, 'teal0'); if (this.t % 0.7 < 0.45) p.rect(sx + 4, y + 6, 8, 1, 'glow'); }
      else { keycap(p, sx, y - 2, cap, on && !this.waiting); if (keys[1]) p.text(sx + cw + 5, y, keyLabel(keys[1]), 'steel'); }
    }
  }
}
