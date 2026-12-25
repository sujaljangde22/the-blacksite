// Lets the bot play the real game in the browser, by pressing real keys.
import type { Game } from '../src/scenes/Game';
import type { PlayerInput, World } from '../src/core/world';
import { Bot, type Driver } from './bot';
import * as script from './script';

type Inside = Game;
const KEYS: [keyof PlayerInput, string][] = [['run', 'ShiftLeft'], ['sneak', 'Space'], ['throwing', 'KeyQ']];
const down = new Set<string>();
const key = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Escape' ? 'Escape' : code, bubbles: true }));
const hold = (code: string, on: boolean) => { if (on !== down.has(code)) { if (on) down.add(code); else down.delete(code); key(on ? 'keydown' : 'keyup', code); } };
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

class Real implements Driver {
  constructor(private readonly scene: Inside) {}
  world(): World { return this.scene.world; }
  closeOverlay(): void { if (this.scene.overlay) { key('keydown', 'Escape'); key('keyup', 'Escape'); } }
  async tick(input: PlayerInput): Promise<void> {
    const from = this.world().time;
    hold('KeyD', input.mx > 0); hold('KeyA', input.mx < 0); hold('KeyS', input.my > 0); hold('KeyW', input.my < 0);
    for (const [k, code] of KEYS) hold(code, input[k] === true);
    if (input.use) key('keydown', 'KeyE');
    // One tick is one sixtieth of a second of play, or one frame while the game stands still.
    for (let i = 0; i < 30; i++) { await frame(); if (this.world().time > from + 0.012 || this.scene.busy || this.scene.overlay) break; }
    if (input.use) key('keyup', 'KeyE');
  }
}
export interface Report { done: boolean; error: string; log: string[]; stats: object; room: string; over: string | null; where: string }
export function play(game: Phaser.Game, choices: script.Choices, from: keyof typeof script | 'start' = 'start'): Report {
  const scene = game.scene.getScene('game') as Inside, bot = new Bot(new Real(scene));
  bot.careful = true;
  const report: Report = { done: false, error: '', log: bot.log, stats: {}, room: '', over: null, where: '' };
  const parts = ['lab', 'storage', 'security', ...(choices.logs ? ['lobbyEarly'] : []), 'reactor', 'escape'] as (keyof typeof script)[];
  const run = parts.slice(from === 'start' ? 0 : parts.indexOf(from));
  void (async () => {
    try {
      while (scene.overlay) await frame();
      await bot.wait(1);
      if (scene.world.player.hiddenIn) { key('keydown', 'KeyE'); key('keyup', 'KeyE'); await bot.wait(1); }
      for (const p of run) await (script[p] as (b: Bot, c: script.Choices) => Promise<void>)(bot, choices); if (choices.logs) { await bot.wait(1.5); scene.shutDown(); } report.done = true;
    } catch (e) { report.error = String(e); }
  })();
  const tick = () => { const w = scene.world; Object.assign(report, { stats: w.state.stats, room: w.room.id, over: w.over, where: `${(w.player.x / 16).toFixed(1)},${(w.player.y / 16).toFixed(1)}` }); if (!report.done && !report.error) setTimeout(tick, 250); };
  tick();
  return report;
}
