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

const settings = loadSettings();
const audio = new Audio();
audio.volumes(settings);

/** Largest whole number of real screen pixels per game pixel, so nothing is ever blurred. */
function zoom(): number {
  const dpr = window.devicePixelRatio || 1;
  const fit = Math.min((window.innerWidth * dpr) / VIEW_W, (window.innerHeight * dpr) / VIEW_H);
  return (fit >= 1 ? Math.floor(fit) : fit) / dpr;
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
    if (on && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => { settings.fullscreen = false; });
    else if (!on && document.fullscreenElement) void document.exitFullscreen();
  },
};
const keys = new Keys(() => settings.keys);

game = new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'game',
  width: VIEW_W, height: VIEW_H,
  backgroundColor: '#05070a',
  pixelArt: true, roundPixels: true,
  scale: { mode: Phaser.Scale.NONE, zoom: zoom() },
  audio: { noAudio: true },
  banner: false,
  disableContextMenu: true,
  scene: [Boot, Game, Title, Hud, Panel, Terminal, Keypad, Wrist, Pause, SettingsScene, Intro, Caught, GameOver, Ending],
  callbacks: { preBoot: (g) => { g.registry.set('app', app); g.registry.set('keys', keys); } },
});

window.addEventListener('resize', () => game.scale.setZoom(zoom()));
document.addEventListener('fullscreenchange', () => { settings.fullscreen = document.fullscreenElement !== null; storeSettings(settings); });

if (import.meta.env.DEV) Object.assign(window, { bs: { game, app, settings } });
