export const ACTIONS = ['up', 'down', 'left', 'right', 'run', 'sneak', 'use', 'throw', 'wrist', 'pause'] as const;
export type Action = (typeof ACTIONS)[number];
export const ACTION_NAMES: Record<Action, string> = {
  up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right',
  run: 'Run', sneak: 'Sneak', use: 'Use', throw: 'Throw bolt', wrist: 'Wrist device', pause: 'Pause',
};
/** Values are KeyboardEvent.code. The first is the one a player can change; the rest are fixed extras. */
export type Bindings = Record<Action, string[]>;

export interface Settings {
  master: number; music: number; effects: number;
  fullscreen: boolean;
  shake: boolean;
  /** Softer alarm strobing and flicker. */
  reducedFlash: boolean;
  senses: 'standard' | 'relaxed';
  keys: Bindings;
}
export const DEFAULTS: Settings = {
  master: 0.8, music: 0.7, effects: 0.9,
  fullscreen: false, shake: true, reducedFlash: false, senses: 'standard',
  keys: {
    up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    run: ['ShiftLeft', 'ShiftRight'], sneak: ['Space'], use: ['KeyE'], throw: ['KeyQ'], wrist: ['Tab', 'KeyI'], pause: ['Escape', 'KeyP'],
  },
};
const KEY = 'blacksite.settings.v1';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Anything missing or malformed in storage falls back to the default. */
export function parseSettings(raw: string | null): Settings {
  const out: Settings = structuredClone(DEFAULTS);
  let v: unknown;
  try { v = JSON.parse(raw ?? ''); } catch { return out; }
  if (!isObj(v)) return out;
  for (const k of ['master', 'music', 'effects'] as const) if (typeof v[k] === 'number' && v[k] >= 0 && v[k] <= 1) out[k] = v[k];
  for (const k of ['fullscreen', 'shake', 'reducedFlash'] as const) if (typeof v[k] === 'boolean') out[k] = v[k];
  if (v.senses === 'relaxed') out.senses = 'relaxed';
  if (isObj(v.keys)) for (const a of ACTIONS) {
    const k = v.keys[a];
    if (Array.isArray(k) && k.length > 0 && k.every((c) => typeof c === 'string')) out.keys[a] = k;
  }
  return out;
}
export function loadSettings(): Settings {
  try { return parseSettings(localStorage.getItem(KEY)); } catch { return structuredClone(DEFAULTS); }
}
export function storeSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private browsing: settings last for this visit */ }
}
/** Short label for a key code: 'KeyW' -> 'W'. */
export function keyLabel(code: string): string {
  const named: Record<string, string> = {
    ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', ShiftLeft: 'Shift', ShiftRight: 'R Shift',
    Space: 'Space', Escape: 'Esc', Tab: 'Tab', Enter: 'Enter', Backspace: 'Bksp', ControlLeft: 'Ctrl', AltLeft: 'Alt', MetaLeft: 'Cmd',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backquote: '`', Backslash: '\\',
  };
  return named[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}
