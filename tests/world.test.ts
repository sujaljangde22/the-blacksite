import { describe, expect, it } from 'vitest';
import { makeWorld, put, run, use } from './fixture';
import { newState, parseSave } from '../src/core/state';
import { parseSettings, DEFAULTS } from '../src/core/settings';
import type { DroneDef, GameState } from '../src/core/types';

const orderly = (over: Partial<DroneDef> = {}): DroneDef => ({ id: 'o', type: 'orderly', zone: 'ward', route: [[12, 6], [12, 9]], ...over });
const on = { ...newState().zones, ward: true, test: false };

describe('rules from the design', () => {
  it('the hum hides footsteps but not broken glass', () => {
    const w = makeWorld({}, { zones: on });
    put(w, 5, 9);
    const glass = run(w, 1, { mx: 1 }).find((e) => e.type === 'noise' && e.source === 'debris');
    expect(glass).toMatchObject({ r: 80 });
  });
  it('freezing fog halves what drones see in the powered Cold Store', () => {
    const cold = { zones: [{ zone: 'cold' as const, x: 0, y: 0, w: 32, h: 12 }], drones: [orderly({ zone: 'cold', route: [[4, 7]] })], lights: [{ x: 8, y: 6, r: 14, zone: 'cold' as const, tint: 'cold' as const }] };
    const w = makeWorld(cold, { zones: { ...newState().zones, cold: true } });
    const reach = () => { const d = w.drones[0]; let far = 0; for (let i = 0; i < d.cone.length; i += 2) far = Math.max(far, Math.hypot(d.cone[i] - d.x, d.cone[i + 1] - d.y)); return far; };
    run(w, 0.1);
    expect(reach()).toBeLessThanOrEqual(3.5 * 16 + 0.01);
    expect(reach()).toBeGreaterThan(2 * 16);
  });
  it('lasers stay off once the reactor has restarted, so nobody is shut in', () => {
    const laser = { kind: 'laser' as const, id: 'beam', x: 9, y: 3, w: 1, h: 8, axis: 'v' as const, zone: 'ward' as const };
    const blocked = (flags: GameState['flags']) => { const w = makeWorld({ objects: [laser] }, { zones: on, flags }); run(w, 6, { mx: 1 }); return w.player.x < 9 * 16; };
    expect(blocked([])).toBe(true);
    expect(blocked(['restarted'])).toBe(false);
  });
});

describe('moving', () => {
  it('moves at the set speeds and stops at walls', () => {
    const w = makeWorld();
    const x = w.player.x;
    run(w, 1, { mx: 1 });
    expect(w.player.x - x).toBeGreaterThan(64);
    expect(w.player.x - x).toBeLessThan(71);
    run(w, 6, { mx: 1, run: true });
    expect(w.player.x).toBeLessThanOrEqual(15 * 16 - 5 + 0.01);
  });
  it('does not pass through walls on a very long frame', () => {
    const w = makeWorld();
    for (let i = 0; i < 40; i++) w.step({ mx: 1, my: 0, run: true, sneak: false, use: false, throwing: false }, 5);
    expect(w.player.x).toBeLessThan(15 * 16);
  });
  it('sneaking is silent, and lit zones halve footsteps', () => {
    const dark = makeWorld();
    expect(run(dark, 2, { mx: 1, sneak: true }).filter((e) => e.type === 'noise')).toHaveLength(0);
    const quiet = run(dark, 1, { mx: -1 }).find((e) => e.type === 'noise');
    const lit = makeWorld({}, { zones: on });
    const loud = run(lit, 1, { mx: 1 }).find((e) => e.type === 'noise');
    expect(quiet?.type === 'noise' && quiet.r).toBe(32);
    expect(loud?.type === 'noise' && loud.r).toBe(16);
  });
});

describe('power and doors', () => {
  it('a panel with one feed moves it between zones', () => {
    const w = makeWorld();
    expect(w.panel('panel')).toMatchObject({ mode: 'route', feeds: 1, used: 1 });
    w.toggleZone('panel', 'ward');
    expect(w.state.zones).toMatchObject({ ward: true, test: false });
    w.toggleZone('panel', 'ward');
    expect(w.panel('panel').used).toBe(0);
  });
  it('a full panel names the zone that will go dark, and it does', () => {
    const w = makeWorld({}, { zones: on });
    expect(w.panel('panel').sheds).toBe('Ward');
    w.toggleZone('panel', 'test');
    expect(w.state.zones.ward).toBe(false);
    w.toggleZone('panel', 'test');
    expect(w.panel('panel').sheds).toBeNull();
  });
  it('powered doors open, close after three seconds, and need power', () => {
    const w = makeWorld();
    put(w, 14, 5);
    use(w);
    expect(w.objState('door').open).toBe(1);
    put(w, 5, 5); w.drain();
    run(w, 3.5);
    expect(w.objState('door').open).toBe(0);
    w.toggleZone('panel', 'ward');
    put(w, 14, 5);
    expect(use(w).some((e) => e.type === 'denied')).toBe(true);
    expect(w.objState('door').open).toBe(0);
  });
  it('stays open when the power dies, and never closes on the player', () => {
    const w = makeWorld();
    put(w, 14, 5); use(w);
    put(w, 15, 5);
    run(w, 6);
    expect(w.objState('door').open).toBe(1);
    w.toggleZone('panel', 'ward');
    put(w, 5, 5); w.drain();
    run(w, 6);
    expect(w.objState('door').open).toBe(1);
    put(w, 15, 5);
    w.toggleZone('panel', 'test');
    run(w, 5);
    expect(w.grid.boxHits(w.player.x, w.player.y, 5, 3)).toBe(false);
  });
  it('a wedge holds a door open without power and can be taken back', () => {
    const w = makeWorld({}, { items: ['wedge'] });
    put(w, 14, 5); use(w); use(w);
    expect(w.state.wedgedDoor).toBe('door');
    w.toggleZone('panel', 'ward');
    run(w, 5);
    expect(w.objState('door').open).toBe(1);
    use(w);
    expect(w.state).toMatchObject({ wedgedDoor: null, items: ['wedge'] });
  });
});

describe('drones', () => {
  it('sleep in dark zones and take three seconds to wake', () => {
    const w = makeWorld({ drones: [orderly()] });
    expect(w.drones[0].awake).toBe(0);
    w.toggleZone('panel', 'ward');
    run(w, 2.8);
    expect(w.drones[0].active).toBe(false);
    run(w, 0.4);
    expect(w.drones[0].active).toBe(true);
    w.toggleZone('panel', 'test');
    run(w, 1.2);
    expect(w.drones[0].awake).toBe(0);
  });
  it('notice, chase and catch a player standing in the open', () => {
    const w = makeWorld({ drones: [orderly()] }, { zones: on });
    put(w, 12, 10);
    const events = run(w, 8);
    const moods = events.flatMap((e) => (e.type === 'mood' ? [e.mood] : []));
    expect(moods.slice(0, 2)).toEqual(['suspicious', 'chase']);
    expect(events.some((e) => e.type === 'alarm' && e.on)).toBe(true);
    expect(events.filter((e) => e.type === 'caught')).toHaveLength(1);
    expect(w.over).toBe('caught');
    expect(w.state.stats).toMatchObject({ caught: 1, spotted: 1 });
    w.restart();
    expect(w.over).toBeNull();
    expect(w.state.stats.caught).toBe(1);
  });
  it('do not see a player hiding in a locker, unless they watched', () => {
    const w = makeWorld({ drones: [orderly({ route: [[3, 9], [12, 9]] })] }, { zones: on });
    put(w, 12, 3);
    use(w);
    expect(w.player.hiddenIn).toBe('locker');
    const events = run(w, 25);
    expect(events.some((e) => e.type === 'caught' || (e.type === 'mood' && e.mood === 'chase'))).toBe(false);
  });
  it('come to look at a thrown bolt', () => {
    const w = makeWorld({ drones: [orderly({ route: [[12, 9], [9, 9]] })] }, { zones: on, bolts: 3 });
    put(w, 2, 4);
    run(w, 1, { throwing: true, mx: 1 });
    const events = run(w, 2);
    expect(w.state.bolts).toBe(2);
    expect(events.some((e) => e.type === 'boltLand')).toBe(true);
    expect(events.some((e) => e.type === 'mood' && e.mood === 'suspicious')).toBe(true);
  });
  it('see three tiles in shadow and seven in light', () => {
    const far = (lights: 'lit' | 'dark') => {
      const w = makeWorld({ drones: [orderly({ route: [[12, 6]] })], ...(lights === 'dark' ? { lights: [] } : {}) }, { zones: on });
      w.drones[0].facing = Math.PI; w.step({ mx: 0, my: 0, run: false, sneak: false, use: false, throwing: false }, 1 / 60);
      put(w, 7, 6); w.step({ mx: 0, my: 0, run: false, sneak: false, use: false, throwing: false }, 1 / 60);
      return w.drones[0].sees;
    };
    expect(far('lit')).toBe(true);
    expect(far('dark')).toBe(false);
  });
  it('a porter works in the dark', () => {
    const w = makeWorld({ drones: [orderly({ type: 'porter' })] });
    put(w, 12, 10);
    expect(run(w, 9).some((e) => e.type === 'caught')).toBe(true);
  });
});

describe('saving', () => {
  it('rejects damaged saves', () => {
    const good = JSON.stringify({ checkpoint: newState(), escapeStart: null });
    expect(parseSave(good)).not.toBeNull();
    for (const bad of [null, '', '{', '{}', '[]', 'null', '{"checkpoint":{"version":1}}', good.replace('"version":1', '"version":9'), good.replace('"lab"', '"attic"'), good.replace('"bolts":0', '"bolts":"x"')]) {
      expect(parseSave(bad)).toBeNull();
    }
  });
  it('settings fall back piece by piece', () => {
    expect(parseSettings('nonsense')).toEqual(DEFAULTS);
    expect(parseSettings('{"master":0.2,"music":7,"keys":{"up":[]}}')).toEqual({ ...DEFAULTS, master: 0.2 });
  });
});

describe('the escape', () => {
  const start = { zones: { ...newState().zones, ward: true, cold: true }, flags: ['linked', 'primed'] as const };
  const room = { objects: [
    { kind: 'switch' as const, id: 'go', x: 1, y: 6, action: 'reactor' as const, zone: 'ward' as const },
    { kind: 'panel' as const, id: 'panel', x: 1, y: 3, group: 'lab' as const },
  ] };
  it('lights everything, runs out of time once, and retries from the start of the escape', () => {
    const w = makeWorld(room, { ...start, flags: [...start.flags] });
    put(w, 2, 6);
    use(w);
    expect(w.state.escape).not.toBeNull();
    expect(Object.values(w.state.zones).every(Boolean)).toBe(true);
    expect(run(w, 200).filter((e) => e.type === 'timeUp')).toHaveLength(1);
    expect(w.over).toBe('timeUp');
    w.restart();
    expect(w.state.escape!.remaining).toBeGreaterThan(120);
  });
  it('each panel blacks out one zone for ten seconds, once', () => {
    const w = makeWorld(room, { ...start, flags: [...start.flags] });
    put(w, 2, 6); use(w);
    expect(w.panel('panel').mode).toBe('blackout');
    expect(w.toggleZone('panel', 'test')).toBe(true);
    expect(w.state.zones.test).toBe(false);
    expect(w.toggleZone('panel', 'ward')).toBe(false);
    run(w, 10.5);
    expect(w.state.zones.test).toBe(true);
    expect(w.panel('panel').mode).toBe('spent');
  });
});

describe('awkward moments', () => {
  it('a save written mid-chase never happens', () => {
    const w = makeWorld({ drones: [orderly()] }, { zones: on });
    put(w, 12, 10);
    for (let i = 0; i < 600 && !w.drones[0].hunting; i++) run(w, 1 / 60);
    expect(w.drones[0].hunting).toBe(true);
    expect(w.checkpoint()).toBe(false);
  });
  it('locker hiding is broken only by a drone that watched you get in', () => {
    const w = makeWorld({ drones: [orderly({ route: [[12, 6]] })] }, { zones: on });
    put(w, 12, 4);
    for (let i = 0; i < 900 && w.drones[0].mood !== 'chase'; i++) run(w, 1 / 60);
    expect(w.drones[0].mood).toBe('chase');
    w.step({ mx: 0, my: -1, run: false, sneak: false, use: true, throwing: false }, 1 / 60);
    run(w, 4);
    expect(w.over).toBe('caught');
  });
  it('a used item cannot be collected twice', () => {
    const w = makeWorld({ objects: [{ kind: 'pickup', id: 'c', x: 5, y: 5, item: 'card1' }] });
    put(w, 5, 5); use(w); use(w); use(w);
    expect(w.state.items).toEqual(['card1']);
  });
  it('throwing with no bolts says so once and does not freeze the player', () => {
    const w = makeWorld({}, { bolts: 0 });
    const events = run(w, 1, { throwing: true, mx: 1 });
    expect(events.filter((e) => e.type === 'denied')).toHaveLength(1);
    expect(w.player.x).toBeGreaterThan(80);
  });
  it('runs with nobody in the room, as behind the title', () => {
    const w = makeWorld();
    Object.assign(w.player, { hiddenIn: 'title', x: -4000, y: -4000 });
    run(w, 2);
    expect(w.objState('door').focus).toBe(false);
    expect(w.hud().prompt).toBeNull();
  });
  it('the wrong code does nothing', () => {
    const w = makeWorld({ objects: [{ kind: 'door', id: 'door', x: 15, y: 5, w: 2, h: 2, axis: 'v', zone: 'test', code: 'log03' }] });
    expect(w.tryCode('door', '0000')).toBe(false);
    expect(w.tryCode('door', '4417')).toBe(true);
    run(w, 1);
    expect(w.objState('door').open).toBe(1);
  });
  it('restarting keeps what was found and the count, and puts the player back at the checkpoint', () => {
    const w = makeWorld({ objects: [{ kind: 'pickup', id: 'c', x: 5, y: 5, item: 'card1' }] });
    const was = { x: w.player.x, y: w.player.y };
    put(w, 5, 5); w.drain();
    expect(use(w).map((e) => e.type)).toContain('checkpoint');
    w.state.stats.caught = 3;
    w.restart();
    expect(w.state.items).toEqual(['card1']);
    expect(w.player).toMatchObject(was);
    expect(w.state.stats.caught).toBe(3);
  });
  it('progress is not saved while something is hunting, only once it gives up', () => {
    const w = makeWorld({ objects: [{ kind: 'pickup', id: 'c', x: 5, y: 5, item: 'card1' }], drones: [orderly()] }, { zones: on });
    put(w, 5, 5); w.drain();
    const d = w.drones[0];
    Object.assign(d, { mood: 'suspicious', target: { x: 12 * 16, y: 9 * 16 }, wait: 1 });
    expect(use(w).map((e) => e.type)).not.toContain('checkpoint');
    put(w, 29, 10);
    expect(run(w, 25).map((e) => e.type)).toContain('checkpoint');
  });
});
