// The game from waking up to both endings, as steps for the bot. Used headless and in the browser.
import type { Bot } from './bot';

export interface Choices { office: 'door' | 'duct'; security: 'code' | 'duct'; lasers: 'lit' | 'dark'; pumps: 'terminal' | 'valves'; secret: boolean; logs: boolean }

export async function lab(b: Bot, c: Choices): Promise<void> {
  if (c.logs) await b.read(logIn(b, 'log01'));
  if (c.office === 'duct') {
    await b.use('duct-ward', 'Crawl in');
    await b.wait(1);
  } else {
    await b.use('lab-ward-door', 'Open'); await b.wait(1);
    await b.use('lab-test-door', 'Open'); await b.wait(1);
    await b.through('lab-office', spot(b, pickup(b, 'card1')));
  }
  await b.use(pickup(b, 'card1'), 'Take Keycard I');
  if (c.logs) await b.read(logIn(b, 'log02'));
  if (c.office === 'duct') { await b.outTo('lab-office', 'lab-test-door', 'Open'); await b.wait(1); } else { await b.use('lab-office', 'Open'); await b.wait(0.4); }
  await b.power('panel-lab', ['ward']);
  if (c.office === 'duct') { await b.use('lab-ward-door', 'Open'); await b.wait(1); }
  await b.through('lab-storage', 'storage');
}
export async function storage(b: Bot, c: Choices): Promise<void> {
  if (c.secret) {
    await b.power('panel-storage', []);
    await b.wait(1);
    await b.use(pickup(b, 'fuse'), 'Take spare fuse');
    if (c.logs) await b.read(logIn(b, 'log09'));
  }
  await b.use(pickup(b, 'bolts'), 'Take loose bolts');
  await b.use(pickup(b, 'wedge'), 'Take door wedge');
  await b.power('panel-storage', ['bay']);
  if (c.logs) await b.read(logIn(b, 'log04'));
  await b.use('crane', 'Run the crane');
  await b.layLow('locker-gantry', 5);
  await b.power('panel-storage', ['cold']);
  if (c.security === 'code') {
    await b.through('storage-cold', spot(b, logIn(b, 'log03')));
    await b.read(logIn(b, 'log03'));
    await b.through('storage-security', 'security');
  } else {
    await b.use('storage-cold', 'Open'); await b.wait(0.4);
    await b.use('storage-cold', 'Wedge door open');
    if (c.logs) await b.read(logIn(b, 'log03'));
    await b.power('panel-storage', []);
    await b.use('duct-cold', 'Crawl in');
    await b.until('the duct', () => b.w.room.id === 'security' && !b.w.over, 5);
  }
}
export async function security(b: Bot, c: Choices): Promise<void> {
  if (c.logs) await b.read(logIn(b, 'log05'));
  if (c.lasers === 'lit') {
    await b.solve('term-laser');
    await b.through('cage-door', spot(b, pickup(b, 'card2')));
    await b.use(pickup(b, 'card2'), 'Take Keycard II');
    await b.outTo('cage-door', 'control-door', 'Open'); await b.wait(1);
  } else { await b.power('panel-security-a', ['control']); await b.use('control-door', 'Open'); await b.wait(1); }
  if (c.lasers === 'lit') await b.power('panel-security-b', ['control']);
  if (c.logs) await b.read(logIn(b, 'log06'));
  await b.solve('term-grid');
  await b.power('panel-security-b', ['bay', 'ward']);
  if (c.lasers === 'dark') {
    await b.power('panel-security-a', ['check', 'bay', 'ward']);
    await b.through('cage-door', spot(b, pickup(b, 'card2')));
    await b.use(pickup(b, 'card2'), 'Take Keycard II');
    await b.outTo('cage-door', 'hatch-security', 'Climb down');
  } else await b.use('hatch-security', 'Climb down');
  await b.until('the hatch', () => b.w.room.id === 'lab' && !b.w.over, 5);
}
export async function lobbyEarly(b: Bot): Promise<void> {
  await b.power('panel-lab', ['ward', 'bay', 'lobby']);
  await b.through('lab-lift', 'lift');
  await b.read(logIn(b, 'log10'));
  await b.through('lift-lab', 'lab');
}
export async function reactor(b: Bot, c: Choices): Promise<void> {
  if (b.w.state.zones.bay !== true) await b.power('panel-lab', ['ward', 'bay']);
  if (b.w.objState('lab-ward-door').open < 0.6) { await b.use('lab-ward-door', 'Open'); await b.wait(1); }
  await b.through('lab-storage', 'storage');
  await b.through('storage-reactor', 'reactor');
  await b.power('panel-reactor', c.pumps === 'terminal' ? ['pump', 'cold', 'core'] : ['cold', 'core']);
  await b.use('pump-door', 'Open'); await b.wait(1);
  if (c.logs) await b.read(logIn(b, 'log07'));
  if (c.pumps === 'terminal') await b.solve('term-pump');
  else for (const [valve, locker] of [['valve1', 'locker-gallery'], ['valve2', 'locker-sluice'], ['valve3', 'locker-valve']]) {
    await b.use(switchFor(b, valve), 'Turn valve'); await b.wait(0.7);
    await b.layLow(locker, 3);
  }
  await b.use('core-door', 'Open'); await b.wait(1);
  if (c.logs) await b.read(logIn(b, 'log08'));
  await b.use('reactor-switch', 'Start the reactor');
  await b.wait(0.6);
}
/** Ends by walking into the lift, or at the lobby panel for the other ending when all the logs were read. */
export async function escape(b: Bot, c?: Choices): Promise<void> {
  const how = b.careful ? {} : { run: true };
  b.hurry = true; b.linger = 0.3;
  for (const door of ['core-door', 'pump-door']) if (b.w.objState(door).open < 0.6) { await b.use(door, 'Open', how); await b.wait(0.4); }
  await b.through('reactor-storage', 'storage', how);
  await b.through('storage-lab', 'lab', how);
  if (b.w.objState('lab-ward-door').open < 0.6) { await b.use('lab-ward-door', 'Open', how); await b.wait(0.4); }
  await b.through('lab-lift', 'lift', how);
  await b.use('lift-call', 'Call the lift', how);
  if (b.careful) await b.layLow('hide-booth', 17);
  await b.until('the lift', () => b.w.has('liftHere'), 25);
  await b.wait(2.5);
  if (b.careful && c?.logs) { await b.use('panel-lift', 'Use power panel'); return; }
  const lift = b.w.room.objects.find((o) => o.id === 'lift')!;
  if (b.careful) await b.walk(lift.x + 1, lift.y + 1);
}
const find = (b: Bot, f: (o: Bot['w']['room']['objects'][number]) => boolean, what: string): string => {
  const o = b.w.room.objects.find(f);
  if (!o) throw new Error(`${b.w.room.id} has no ${what}`);
  return o.id;
};
const logIn = (b: Bot, log: string): string => find(b, (o) => o.kind === 'log' && o.log === log, log);
const pickup = (b: Bot, item: string): string => find(b, (o) => o.kind === 'pickup' && o.item === item, item);
const switchFor = (b: Bot, action: string): string => find(b, (o) => o.kind === 'switch' && o.action === action, action);
const spot = (b: Bot, id: string): [number, number] => { const o = b.w.room.objects.find((q) => q.id === id)!; return [o.x, o.y]; };
