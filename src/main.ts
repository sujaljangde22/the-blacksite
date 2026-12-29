import Phaser from 'phaser';
import { VIEW_H, VIEW_W } from './core/types';
import { loadSettings, storeSettings } from './core/settings';
import { loadSave } from './core/state';
import { Audio } from './audio/Audio';
import type { AppApi, SaveSummary } from './contracts';
import { Keys } from './input/Keys';
import { Boot } from './scenes/Boot';
import { Game, type GameStart } from './scenes/Game';
import { Title } from './scenes/Title';
import { SettingsScene } from './scenes/Settings';
import { Hud } from './scenes/Hud';
import { Panel } from './scenes/Panel';
import { Terminal } from './scenes/Terminal';
import { Keypad } from './scenes/Keypad';
import { forgetMarks, Wrist } from './scenes/Wrist';
import { Pause } from './scenes/Pause';
import { Intro } from './scenes/Intro';
import { Caught } from './scenes/Caught';
import { GameOver } from './scenes/GameOver';
import { Ending } from './scenes/Ending';
import { notice, type Notice } from './render/notice';

const settings = loadSettings();
// Browsers only go fullscreen after a key press or click, so a new visit always starts in the window.
settings.fullscreen = false;
const audio = new Audio();
audio.volumes(settings);

/** Largest whole number of real screen pixels per game pixel, so nothing is ever blurred. */
function zoom(): number {
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min((window.innerWidth * dpr) / VIEW_W, (window.innerHeight * dpr) / VIEW_H);
  return Math.max(0.1, fit >= 1 ? Math.floor(fit) : fit) / dpr; // a window can briefly report no size at all
}

let game: Phaser.Game;
const SCENES = ['boot', 'hud', 'panel', 'terminal', 'keypad', 'wrist', 'pause', 'settings', 'intro', 'caught', 'gameover', 'ending', 'title', 'game'];
function start(mode: GameStart['mode']): void {
  for (const k of SCENES) game.scene.stop(k);
  game.scene.start('game', { mode } satisfies GameStart);
  if (mode === 'attract') { game.scene.start('title'); game.scene.bringToTop('title'); }
}
const app: AppApi = {
  settings, audio,
  saveSettings: () => { storeSettings(settings); audio.volumes(settings); },
  save: (): SaveSummary | null => {
    const s = loadSave()?.checkpoint;
    return s ? { room: s.room, time: s.stats.time, logs: s.logs.length } : null;
  },
  newGame: () => { forgetMarks(); start('new'); },
  continueGame: () => start('continue'),
  toTitle: () => start('attract'),
  setFullscreen: (on) => {
    settings.fullscreen = on;
    const refused = (): void => { settings.fullscreen = document.fullscreenElement !== null; };
    if (on && !document.fullscreenElement) void (async () => { await document.documentElement.requestFullscreen(); })().catch(refused);
    else if (!on && document.fullscreenElement) void document.exitFullscreen().catch(refused);
  },
};
const keys = new Keys(() => settings.keys);

const RELOAD = 'Press Enter to load the page again. The game saves in every room and at every power panel.';
let halted = false;
/** The game cannot go on by itself. Says so, and offers the one thing that helps. */
function halt(title: string, lines: string[]): void {
  if (halted) return;
  halted = true;
  notice(title, lines);
  window.addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') window.location.reload(); }, true);
}

/** The graphics driver can take the picture away at any time (sleep, a crash, an update). The game waits, and says why. */
function watchPicture(g: Phaser.Game): void {
  let shown: Notice | null = null, slow = 0;
  const listen = (on: boolean): void => {
    for (const type of ['keydown', 'pointerdown']) if (on) window.addEventListener(type, go, true); else window.removeEventListener(type, go, true);
  };
  const go = (e: Event): void => {
    e.stopImmediatePropagation(); e.preventDefault();
    listen(false);
    shown?.close(); shown = null;
    keys.clear(); g.resume();
  };
  g.renderer.on(Phaser.Renderer.Events.LOSE_WEBGL, () => {
    g.pause();
    // It can go again before the player has answered the last message.
    listen(false); window.clearTimeout(slow);
    shown?.close();
    shown = notice('PICTURE LOST', ['The graphics card stopped drawing. Waiting for it to come back.']);
    slow = window.setTimeout(() => { shown?.close(); shown = null; halt('PICTURE LOST', ['The graphics card stopped drawing and has not come back.', RELOAD]); }, 8000);
  });
  g.renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, () => {
    window.clearTimeout(slow);
    if (halted) { window.location.reload(); return; }
    shown?.set('PICTURE BACK', ['Nothing moved while it was gone.', 'Press any key to go on.']);
    listen(true);
  });
}

function run(): void {
  // One failed frame stops Phaser's clock for good, which would leave a frozen picture and no explanation.
  window.addEventListener('error', () => {
    const at = game?.loop?.frame ?? -1;
    window.setTimeout(() => {
      if (document.hidden || (game?.loop?.frame ?? -1) !== at) return;
      halt('STOPPED', ['Something went wrong and the game cannot go on.', RELOAD]);
    }, 1500);
  });
  game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    width: VIEW_W, height: VIEW_H,
    backgroundColor: '#05070a',
    pixelArt: true, roundPixels: true,
    // Phaser's default of 16 makes every pixel ask which of 16 textures it is from. Without a graphics card that is a sixth of the frame.
    maxTextures: 4,
    scale: { mode: Phaser.Scale.NONE, zoom: zoom() },
    audio: { noAudio: true },
    banner: false,
    disableContextMenu: true,
    scene: [Boot, Game, Title, Hud, Panel, Terminal, Keypad, Wrist, Pause, SettingsScene, Intro, Caught, GameOver, Ending],
    callbacks: { preBoot: (g) => { g.registry.set('app', app); g.registry.set('keys', keys); }, postBoot: watchPicture },
  });
  window.addEventListener('resize', () => game.scale.setZoom(zoom()));
  document.addEventListener('fullscreenchange', () => { settings.fullscreen = document.fullscreenElement !== null; storeSettings(settings); });
  if (import.meta.env.DEV) Object.assign(window, { bs: { game, app, settings } });
}

function hasWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // browsers allow only a few at once, so hand it straight back
    return gl !== null;
  } catch { return false; }
}
/** A finger and nothing else. Tablets with a trackpad and laptops with a touch screen are not included. */
const touchOnly = (): boolean => navigator.maxTouchPoints > 0
  && (!window.matchMedia('(any-pointer: fine)').matches || Math.min(window.screen.width, window.screen.height) < 500);

document.getElementById('plain')?.remove();
if (!hasWebGL()) {
  halt('NO PICTURE', ['This game draws with WebGL, and this browser has it turned off or does not have it.',
    'Turn on hardware acceleration in the browser settings, or try another browser. Then press Enter to load the page again.']);
} else if (touchOnly()) {
  const n = notice('KEYBOARD NEEDED', ['The Blacksite is played with a keyboard. Open this page on a computer.', 'If a keyboard is connected, press any key.']);
  window.addEventListener('keydown', () => { n.close(); run(); }, { once: true });
} else run();
