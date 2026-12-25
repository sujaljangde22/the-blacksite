import { describe, expect, it } from 'vitest';
import { escape, lab, lobbyEarly, reactor, security, storage, type Choices } from '../dev/script';
import { Headless } from './driver';

const LONG: Choices = { office: 'duct', security: 'code', lasers: 'lit', pumps: 'valves', secret: true, logs: true };
const SHORT: Choices = { office: 'door', security: 'duct', lasers: 'dark', pumps: 'terminal', secret: false, logs: false };

const play = async (d: Headless, c: Choices, upTo: 'reactor' | 'end'): Promise<Headless> => {
  const b = d.bot;
  await b.wait(0.2);
  try {
    await lab(b, c); await storage(b, c); await security(b, c);
    if (c.logs) await lobbyEarly(b);
    await reactor(b, c);
    if (upTo === 'end') await escape(b, c);
  } catch (e) { throw new Error(`${(e as Error).message}\nmoods: ${d.moods()}`); }
  return d;
};

describe('every lock and puzzle, without drones', () => {
  it('the long way: all ten logs, both choices open at the lift', async () => {
    const { bot: b } = await play(new Headless(false), LONG, 'end');
    expect(b.w.state.logs.length).toBe(10);
    expect(b.w.panel('panel-lift').canShutDown).toBe(true);
    const lift = b.w.room.objects.find((o) => o.id === 'lift')!;
    await b.walk(lift.x + 1, lift.y + 1);
    expect(b.w.over).toBe('lift');
  });
  it('the short way, without extras', async () => {
    const { bot: b } = await play(new Headless(false), SHORT, 'end');
    expect(b.w.panel('panel-lift').canShutDown).toBe(false);
    expect(b.w.state.escape!.remaining).toBeGreaterThan(15);
  });
});

describe('sneaking past live drones, from waking up to the lift', () => {
  for (const [name, c] of [['the long way', LONG], ['the short way', SHORT]] as const) {
    it(name, async () => {
      const d = await play(new Headless(true), c, 'end');
      if (c.logs) expect(d.game.panel('panel-lift').canShutDown).toBe(true); else expect(d.game.over).toBe('lift');
      expect(d.game.state.escape!.remaining).toBeGreaterThan(30);
      expect(d.game.state.stats, d.moods()).toMatchObject({ caught: 0, spotted: 0 });
    }, 60000);
  }
});
