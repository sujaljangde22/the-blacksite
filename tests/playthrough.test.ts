import { describe, expect, it } from 'vitest';
import { ROOMS } from '../src/content/rooms';
import { newState } from '../src/core/state';
import { World } from '../src/core/world';
import { Bot, type Driver } from '../dev/bot';
import { escape, lab, lobbyEarly, reactor, security, storage, type Choices } from '../dev/script';

/** Steps the simulation directly. Drones are removed: this checks that every step of the game works, not the stealth. */
export class Headless implements Driver {
  readonly game = new World(ROOMS, { fresh: newState() }, { relaxed: false });
  bot: Bot | null = null;
  constructor() { this.game.drones = []; this.game.cameras = []; }
  world(): World { return this.game; }
  closeOverlay(): void { /* nothing is open without a screen */ }
  tick(input: Parameters<World['step']>[0]): void {
    this.game.step(input, 1 / 60);
    for (const e of this.game.drain()) {
      this.bot?.events.push(e);
      if (e.type === 'room') { this.game.enter(e.to, e.spawn); this.game.drones = []; this.game.cameras = []; }
    }
    if (this.game.state.escape) this.game.drones = [];
  }
}
const play = async (c: Choices): Promise<Bot> => {
  const d = new Headless(), b = new Bot(d);
  d.bot = b;
  await b.wait(0.2);
  await lab(b, c); await storage(b, c); await security(b, c);
  if (c.logs) await lobbyEarly(b);
  await reactor(b, c); await escape(b);
  return b;
};

describe('playing from start to finish', () => {
  it('everything, the careful way: all ten logs, both choices open at the lift', async () => {
    const b = await play({ office: 'duct', security: 'code', lasers: 'lit', pumps: 'valves', secret: true, logs: true });
    expect(b.w.state.logs.length).toBe(10);
    expect(b.w.panel('panel-lift').canShutDown).toBe(true);
    const lift = b.w.room.objects.find((o) => o.id === 'lift')!;
    await b.walk(lift.x + 1, lift.y + 1);
    expect(b.w.over).toBe('lift');
  });
  it('the other way at every choice, without extras', async () => {
    const b = await play({ office: 'door', security: 'duct', lasers: 'dark', pumps: 'terminal', secret: false, logs: false });
    expect(b.w.panel('panel-lift').canShutDown).toBe(false);
    expect(b.w.state.escape!.remaining).toBeGreaterThan(15);
  });
});
