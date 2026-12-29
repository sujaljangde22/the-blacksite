// Bench for the interface: opens any screen against a pretend game.
//   ?page=<scene key>|fonts   &state=<comma list, see below>   &scale=3
// state: linked, spare, blackout, dead, spent, shutdown, lab|storage|security|reactor|lift (panel and room),
//        laser|grid|pump (terminal), known, dark, hidden, sneak, run, loud, suspicious, search, chase, alarm, locked,
//        timer|late, lift, toasts, nosave, few, full, log=<id> as &log=log03, flash (reduced), relaxed,
//        surface|blackout as &ending=
// window.calls lists everything the screens asked the game to do.
import Phaser from 'phaser';
import type { AppApi, HudView, PanelView, SceneData, UiGame } from '../src/contracts';
import type { GameState, RoomId, TerminalId, ZoneId } from '../src/core/types';
import { BOARDS, isSolved } from '../src/core/circuit';
import { DEFAULTS } from '../src/core/settings';
import { CODES, LOGS } from '../src/content/logs';
import { PANEL_GROUPS, ROOM_NAMES, ZONES, ZONE_IDS } from '../src/content/zones';
import { bakeFonts, FONT } from '../src/ui/font';
import { grain, Paint, wrap } from '../src/ui/paint';

const q = new URLSearchParams(location.search);
const page = q.get('page') ?? 'title';
const st = new Set((q.get('state') ?? '').split(',').filter(Boolean));
const calls: string[] = [];
const call = (s: string): void => { calls.push(s); console.log(`call: ${s}`); };

// ------------------------------------------------------------------ pretend game
const linked = st.has('linked') || st.has('blackout') || st.has('spent') || st.has('shutdown') || st.has('reactor') || st.has('lift') && page === 'panel' || st.has('full');
const escape = st.has('blackout') || st.has('spent') || st.has('shutdown') || st.has('timer') || st.has('late');
const room: RoomId = (['lab', 'storage', 'security', 'reactor', 'lift'] as const).find((r) => st.has(r)) ?? 'lab';
const zones = Object.fromEntries(ZONE_IDS.map((z) => [z, escape || (linked ? ['ward', 'cold', 'control'].includes(z) : ['test', 'bay', 'check'].includes(z))])) as Record<ZoneId, boolean>;
let litOrder = ZONE_IDS.filter((z) => zones[z]);
const nLogs = st.has('few') ? 1 : st.has('full') || st.has('shutdown') ? 10 : 5;
const state: GameState = {
  version: 1, room, at: { x: 0, y: 0, dir: 's' }, zones,
  items: st.has('few') ? [] : st.has('full') ? ['card1', 'card2', 'wedge', 'fuse'] : ['card1', 'wedge'],
  bolts: st.has('few') ? 0 : 2, wedgedDoor: null, openDoors: [], flags: linked ? ['linked'] : [],
  logs: LOGS.slice(0, nLogs).map((l) => l.id), taken: [], boards: {},
  visited: st.has('few') ? ['lab'] : linked ? ['lab', 'storage', 'security', 'reactor'] : ['lab', 'storage'],
  escape: escape ? { remaining: 104, usedPanels: [] } : null,
  stats: { time: 761, spotted: 3, caught: 1 },
};
const WAKES: Record<ZoneId, string> = {
  ward: '', test: '1 Orderly', bay: '2 Orderlies', cold: '1 Orderly', check: '2 cameras', control: '1 Orderly', pump: '2 Orderlies, 1 camera', core: '', lobby: '1 Orderly',
};
const TITLES: Record<RoomId, string> = { lab: 'Laboratory power', storage: 'Storage power', security: 'Security power', reactor: 'Reactor power', lift: 'Lift Lobby power' };
const feeds = linked ? (st.has('spare') || st.has('full') ? 4 : 3) : 1;
let blackoutUsed = st.has('spent');
const term: TerminalId = (['laser', 'grid', 'pump'] as const).find((x) => st.has(x)) ?? 'grid';
const board = BOARDS[term];
const turns = [...board.start];

const now = (): number => performance.now() / 1000;
const ui: UiGame = {
  state,
  hud(): HudView {
    const mood = st.has('chase') ? 'chase' : st.has('search') ? 'search' : st.has('suspicious') ? 'suspicious' : 'patrol';
    const step = (now() * 2) % 1;
    const far = st.has('run') ? 5 : st.has('loud') ? 2.5 : 1;
    return {
      lit: !st.has('dark'), light: st.has('dark') ? 0.1 : 0.9, noise: st.has('sneak') || st.has('hidden') ? 0 : far * 16 * Math.max(0, 1 - step * 1.4),
      move: st.has('sneak') ? 'sneak' : st.has('run') ? 'run' : 'walk', hidden: st.has('hidden'),
      bolts: state.bolts, items: state.items, wedgePlaced: false,
      objective: (window as unknown as { objective?: string }).objective ?? 'Find a way into Storage',
      prompt: st.has('locked') ? { text: 'Needs Keycard I', x: 262, y: 118, ok: false } : st.has('none') ? null : { text: 'Open', x: 262, y: 118, ok: true },
      mood, awareness: mood === 'chase' ? 1 : mood === 'search' ? 0.5 : mood === 'suspicious' ? 0.6 : st.has('watched') ? 0.25 : 0, alarm: st.has('alarm') || mood === 'chase',
      timer: st.has('timer') ? Math.max(0, 107.4 - (now() - started)) : st.has('late') ? Math.max(0, 18.2 - (now() - started)) : null,
      lift: st.has('arriving') ? Math.max(0, 12 - (now() - started)) : null,
    };
  },
  panel(id): PanelView {
    const group = id as RoomId;
    const list = linked ? ZONE_IDS : PANEL_GROUPS[group];
    const mode = st.has('dead') ? 'dead' : escape ? (blackoutUsed ? 'spent' : 'blackout') : 'route';
    return {
      id, title: TITLES[group], mode, feeds, used: ZONE_IDS.filter((z) => list.includes(z) && zones[z]).length,
      zones: ZONES.filter((z) => list.includes(z.id)).map((z) => ({ id: z.id, room: z.room, name: z.name, on: zones[z.id], wakes: WAKES[z.id], runs: z.id === 'ward' ? 'Storage door' : '', here: z.room === group })),
      canShutDown: st.has('shutdown'),
      sheds: litOrder.length >= feeds ? ZONES.find((z) => z.id === litOrder[0])!.name : null,
    };
  },
  toggleZone(panelId, zone) {
    call(`toggleZone ${panelId} ${zone}`);
    if (escape) { if (blackoutUsed) return false; zones[zone] = false; blackoutUsed = true; return true; }
    if (zones[zone]) { zones[zone] = false; litOrder = litOrder.filter((z) => z !== zone); return true; }
    if (litOrder.length >= feeds) { const old = litOrder.shift()!; zones[old] = false; }
    zones[zone] = true; litOrder.push(zone);
    return true;
  },
  shutDown: () => call('shutDown'),
  terminal: () => ({ terminal: term, title: { laser: 'Laser control', grid: 'Grid console', pump: 'Pump control' }[term], board, turns, solved: isSolved(board, turns) }),
  turnTile(_id, i) { if (!isSolved(board, turns)) turns[i]++; },
  keypad: () => ({ title: 'Stairs to Security', code: CODES.log03, known: st.has('known') }),
  tryCode(_id, code) { call(`tryCode ${code}`); return code === CODES.log03; },
  map: () => (Object.keys(ROOM_NAMES) as RoomId[]).map((r) => ({
    room: r, name: ROOM_NAMES[r], visited: state.visited.includes(r), here: r === room, zones: ZONES.filter((z) => z.room === r).map((z) => ({ id: z.id, name: z.name, on: zones[z.id] })),
  })),
  closeOverlay() { call('closeOverlay'); game.scene.stop(page); if (q.has('reopen')) setTimeout(() => open(page), 500); },
  restartCheckpoint() { call('restartCheckpoint'); game.scene.stop(page); },
};
const settings = structuredClone(DEFAULTS);
if (st.has('flash')) settings.reducedFlash = true;
if (st.has('relaxed')) settings.senses = 'relaxed';
if (q.has('use')) settings.keys.use = [q.get('use')!];
const played: string[] = [];
const app: AppApi = {
  settings,
  audio: {
    pulse: 0.5, unlock: () => call('unlock'), volumes: () => { /* silent bench */ }, play: (id) => { played.push(id); }, music: (m) => call(`music ${m}`),
    mood: () => { /* silent bench */ }, hum: () => { /* silent bench */ }, drones: () => { /* silent bench */ }, alarm: () => { /* silent bench */ }, paused: () => { /* silent bench */ },
  },
  saveSettings: () => call('saveSettings'),
  save: () => (st.has('nosave') ? null : { room: 'storage', time: 761, logs: 4 }),
  newGame: () => call('newGame'), continueGame: () => call('continueGame'), toTitle: () => call('toTitle'),
  setFullscreen: (on) => call(`setFullscreen ${on}`),
};

// ------------------------------------------------------------------ stand-in for the game picture
class Behind extends Phaser.Scene {
  constructor() { super('behind'); }
  create(): void {
    bakeFonts(this);
    const p = new Paint(this);
    p.rect(0, 0, 480, 270, 'ink');
    if (!q.has('plain')) for (let ty = 0; ty < 17; ty++) for (let tx = 0; tx < 30; tx++) {
      const x = tx * 16, y = ty * 16, right = tx > 14;
      const wall = ty < 3 || (tx === 14 || tx === 15) && ty !== 8 && ty !== 9;
      if (wall) { p.rect(x, y, 16, 16, ty === 2 ? (right ? 'steel' : 'navy') : 'black'); if (ty === 2) p.rect(x, y + 12, 16, 4, right ? 'slate' : 'coal').rect(x + 15, y, 1, 12, right ? 'slate' : 'coal'); continue; }
      p.rect(x, y, 16, 16, right ? 'haze' : 'coal').rect(x, y, 15, 15, right ? (grain(tx, ty) > 0.8 ? 'haze' : 'steel') : (grain(tx, ty) > 0.8 ? 'navy' : 'coal'));
      if (right && Math.hypot(tx - 22, ty - 9) < 4.5) p.dither(x, y, 16, 16, 'mist', 6);
    }
    if (!q.has('plain')) { p.rect(320, 96, 40, 18, 'iron2').rect(320, 96, 40, 4, 'iron3').rect(60, 150, 16, 32, 'slate').rect(236, 124, 8, 18, 'bone'); }
    p.commit();
  }
}
class Fonts extends Phaser.Scene {
  constructor() { super('fonts'); }
  create(): void {
    bakeFonts(this);
    const p = new Paint(this);
    p.rect(0, 0, 480, 270, 'ink');
    p.text(8, 6, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123', 'frost', { font: FONT.head });
    p.text(8, 25, "456789 SETTINGS 1:47.3 A,B-C/D'E+F?&", 'frost', { font: FONT.head });
    p.text(8, 46, 'BLACKSITE', 'bone', { font: FONT.title });
    p.text(170, 46, 'THE LIFT SEALED', 'bone', { font: FONT.title });
    p.text(8, 86, '0123456789 MNQRV', 'mist', { font: FONT.title });
    let y = 128;
    for (const b of LOGS[2].body) y = p.lines(8, y, wrap(b, 220), 'frost') + 5;
    p.text(240, 128, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789', 'frost');
    p.text(240, 140, 'abcdefghijklmnopqrstuvwxyz .,:;!?\'"-()/&+%#', 'frost');
    p.text(240, 152, 'Test Wing. Lift Lobby, To Type AVATAR WAY 12:41', 'mist');
    this.add.bitmapText(240, 166, FONT.text, 'Phaser: Test Wing, To Type').setTint(0x7fe3dc);
    this.add.bitmapText(240, 178, FONT.head, 'PHASER 1:24').setTint(0x7fe3dc);
    p.text(240, 200, 'PAUSED 0:59', 'frost', { font: FONT.big });
    p.commit();
  }
}

// ------------------------------------------------------------------ start
const files = import.meta.glob(['../src/scenes/*.ts', '!../src/scenes/Game.ts', '!../src/scenes/Boot.ts'], { eager: true }) as Record<string, Record<string, unknown>>;
const scenes = Object.values(files).flatMap((m) => Object.values(m)).filter((c): c is typeof Phaser.Scene => typeof c === 'function' && c.prototype instanceof Phaser.Scene);
let started = 0;
function open(key: string): void {
  const data: Partial<SceneData> = {
    settings: { back: 'title' }, panel: { id: room }, terminal: { id: 'term' }, keypad: { id: 'door' }, wrist: q.has('log') ? { log: q.get('log')! } : {},
    caught: { by: 'Orderly', zone: 'Test Wing' },
    ending: { ending: q.get('ending') === 'blackout' ? 'blackout' : 'surface', time: 1450, spotted: 3, caught: 1, logs: nLogs },
  };
  started = now();
  game.scene.start(key, data[key as keyof SceneData]);
}
const game = new Phaser.Game({
  type: Phaser.AUTO, width: 480, height: 270, zoom: Number(q.get('scale') ?? 3), parent: 'game', pixelArt: true, roundPixels: true, backgroundColor: '#05070a',
  scene: [Behind, Fonts, ...scenes],
  callbacks: {
    postBoot: (g) => {
      g.registry.set('ui', ui); g.registry.set('app', app);
      setTimeout(() => {
        open(page);
        if (page === 'hud' && st.has('toasts')) {
          const hud = g.scene.getScene('hud') as unknown as { toast(t: string, k: string): void };
          setTimeout(() => hud.toast('Saved', 'save'), 100);
          setTimeout(() => hud.toast('Keycard I. Opens Storage', 'item'), 300);
          setTimeout(() => hud.toast('The hatch is open', 'info'), 500);
          setTimeout(() => hud.toast('No power to this door', 'warn'), 700);
        }
        Object.assign(window, { ready: true });
      }, 120);
    },
  },
});
Object.assign(window, { game, calls, played, ui, app });
