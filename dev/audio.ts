// Sound check. Buttons and sliders to listen with, and `window.renderAll()` to measure with:
// it plays every sound through the real mixer into an offline context and reports what came out.
import type { DroneVoice, SfxId } from '../src/contracts';
import type { DroneMood } from '../src/core/types';
import { Audio, Engine } from '../src/audio/Audio';
import { SFX } from '../src/audio/sfx';
import type { MoodId, TrackId } from '../src/audio/music';

const IDS = Object.keys(SFX) as SfxId[];
const MOODS: DroneMood[] = ['patrol', 'suspicious', 'search', 'chase', 'return'];
const TRACKS: TrackId[] = ['title', 'game', 'escape', 'surface', 'blackout', 'none'];

// ------------------------------------------------------------ measuring

const RATE = 48000;
/**
 * When a measured sound starts, in seconds. The browser's compressor fades itself in over the first tenth of a
 * second of a context's life; anything shorter that starts at 0 reads up to 10 dB too quiet.
 */
const WARM = 0.5;
type Setup = (e: Engine) => void;

async function render(secs: number, setup: Setup): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.ceil(secs * RATE), RATE);
  setup(new Engine(ctx, 0, 7));
  return ctx.startRendering();
}

function biquad(d: Float32Array, b: number[], a: number[]): Float32Array {
  const out = new Float32Array(d.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) {
    const x = d[i]!, y = b[0]! * x + b[1]! * x1 + b[2]! * x2 - a[0]! * y1 - a[1]! * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    out[i] = y;
  }
  return out;
}
/** Loudness weighting from ITU-R BS.1770 (48 kHz coefficients). */
const weigh = (d: Float32Array): Float32Array => biquad(
  biquad(d, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585]),
  [1, -2, 1], [-1.99004745483398, 0.99007225036621]);
/** What is left on a laptop speaker: second-order high-pass at 220 Hz, twice. */
function small(d: Float32Array): Float32Array {
  const w = (2 * Math.PI * 220) / RATE, al = Math.sin(w) / 1.4142, c = Math.cos(w), a0 = 1 + al;
  const b = [(1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0], a = [(-2 * c) / a0, (1 - al) / a0];
  return biquad(biquad(d, b, a), b, a);
}
const dB = (v: number): number => Math.round(20 * Math.log10(Math.max(1e-7, v)) * 10) / 10;

/** Mean square of both channels in windows of `len` seconds. */
function windows(chans: Float32Array[], len: number): Float64Array {
  const n = Math.floor(len * RATE), out = new Float64Array(Math.floor(chans[0]!.length / n));
  for (let w = 0; w < out.length; w++) {
    let s = 0;
    for (const c of chans) for (let i = w * n; i < (w + 1) * n; i++) s += c[i]! * c[i]!;
    out[w] = s / n;
  }
  return out;
}
/** Loudest `span` seconds of the weighted signal, in LUFS-like decibels. */
function loudest(chans: Float32Array[], span: number): number {
  const w = windows(chans.map(weigh), 0.02), k = Math.max(1, Math.round(span / 0.02));
  let best = 0, sum = 0;
  for (let i = 0; i < w.length; i++) { sum += w[i]!; if (i >= k) sum -= w[i - k]!; if (i >= k - 1) best = Math.max(best, sum / k); }
  return Math.round((-0.691 + 10 * Math.log10(Math.max(1e-12, best))) * 10) / 10;
}
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k), a = i + k, b = a + len / 2;
      const xr = re[b]! * wr - im[b]! * wi, xi = re[b]! * wi + im[b]! * wr;
      re[b] = re[a]! - xr; im[b] = im[a]! - xi; re[a] = re[a]! + xr; im[a] = im[a]! + xi;
    }
  }
}
/** Power spectrum of `size` samples from `at`. */
function spectrum(d: Float32Array, at: number, size: number): Float64Array {
  const re = new Float64Array(size), im = new Float64Array(size), out = new Float64Array(size / 2);
  for (let i = 0; i < size; i++) re[i] = (d[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  fft(re, im);
  for (let i = 0; i < size / 2; i++) out[i] = re[i]! ** 2 + im[i]! ** 2;
  return out;
}

interface Report { peak: number; rms: number; loud: number; small: number; /** Largest channel average: should be nothing. */ dc: number; dur: number; centroid: number; attack: number; bad: number; click: number }
function measure(b: AudioBuffer): Report {
  const ch = [b.getChannelData(0), b.getChannelData(1)];
  const dc = Math.max(...ch.map((c) => Math.abs(c.reduce((s, v) => s + v, 0) / c.length)));
  let peak = 0, bad = 0, click = 0;
  for (const c of ch) for (let i = 0; i < c.length; i++) {
    const v = c[i]!;
    if (!Number.isFinite(v)) bad++; else if (Math.abs(v) > peak) peak = Math.abs(v);
    // A jump out of near silence with nothing before or after it to explain it.
    if (i > 480 && Math.abs(v - c[i - 1]!) > click) click = Math.abs(v - c[i - 1]!);
  }
  const w = windows(ch, 0.01), floor = 2 * 10 ** (-50 / 10);
  let first = -1, last = -1, sum = 0, n = 0, top = 0, topAt = 0;
  w.forEach((v, i) => { if (v > floor) { if (first < 0) first = i; last = i; sum += v / 2; n++; } if (v > top) { top = v; topAt = i; } });
  let num = 0, den = 0;
  for (let at = 0; at + 4096 < b.length; at += 2048) spectrum(ch[0]!, at, 4096).forEach((p, i) => { num += p * i; den += p; });
  return {
    peak: Math.round(peak * 1000) / 1000, rms: dB(Math.sqrt(sum / Math.max(1, n))), loud: loudest(ch, 0.1), small: loudest(ch.map(small), 0.1), dc: dB(dc),
    dur: first < 0 ? 0 : Math.round((last - first + 1)) / 100, centroid: den ? Math.round(((num / den) * RATE) / 4096) : 0,
    attack: first < 0 ? 0 : (topAt - first) / 100, bad, click: Math.round(click * 1000) / 1000,
  };
}

/** Plays the way the game does: music written a little ahead, finished sounds unhooked as time passes. */
async function perform(track: TrackId, secs: number, act?: (e: Engine, t: number) => void): Promise<{ buffer: AudioBuffer; msPerSecond: number; mostVoices: number; left: number }> {
  const ctx = new OfflineAudioContext(2, secs * RATE, RATE), e = new Engine(ctx, 0, 7), step = (128 * 40) / RATE;
  let most = 0;
  const count = (): number => e.music.voices + e.sfx.count + e.drones.count;
  const tick = (): void => { const t = ctx.currentTime; act?.(e, t); e.tick(t, t + 0.9); most = Math.max(most, count()); };
  e.music.play(track, 0);
  tick();
  for (let t = step; t < secs - step; t += step) void ctx.suspend(t).then(() => { tick(); void ctx.resume(); });
  const from = performance.now(), buffer = await ctx.startRendering(), spent = performance.now() - from;
  e.drones.update([], secs); e.tick(secs, 0); e.tick(secs + 60, 0);
  return { buffer, msPerSecond: Math.round(spent / secs), mostVoices: most, left: count() };
}
/** What a long stretch costs (milliseconds of work per second of sound) and whether anything is left behind. */
async function soak(track: TrackId, secs: number, play = false): Promise<object> {
  const { buffer, ...cost } = await perform(track, secs, play ? busy : undefined), m = measure(buffer);
  return { ...cost, peak: m.peak, loud: m.loud, bad: m.bad };
}

const drone = (type: DroneVoice['type'], mood: DroneMood, near = 1, awake = 1, pan = 0): DroneVoice => ({ id: type, type, mood, awake, near, pan });
/** Feed drones the way the game does, many times a second. */
function fly(e: Engine, from: number, to: number, at: (t: number) => DroneVoice[]): void {
  for (let t = from; t < to; t += 0.04) e.drones.update(at(t), t);
}
const loudVolumes = { master: 1, music: 1, effects: 1 };

/** Everything that can be heard, by name: seconds to render, and how to start it. */
function catalogue(): Record<string, [number, Setup]> {
  const all: Record<string, [number, Setup]> = {};
  for (const id of IDS) all[id] = [['reactorStart', 'crane', 'ending', 'liftCall', 'liftHere', 'blackout'].includes(id) ? 11 : 6, (e) => e.sfx.play(id, WARM)];
  for (const type of ['orderly', 'porter'] as const) for (const m of MOODS) all[`${type}:${m}`] = [8, (e) => fly(e, 0, 8, () => [drone(type, m)])];
  all['orderly:far'] = [8, (e) => fly(e, 0, 8, () => [drone('orderly', 'patrol', 0.3)])];
  all['porter:far'] = [8, (e) => fly(e, 0, 8, () => [drone('porter', 'patrol', 0.3)])];
  all['orderly:waking'] = [6, (e) => fly(e, 0, 6, (t) => [drone('orderly', 'patrol', 1, Math.min(1, t / 3))])];
  all['orderly:pass'] = [8, (e) => fly(e, 0, 8, (t) => [drone('orderly', 'patrol', 1 - Math.abs(t - 4) / 4, 1, (t - 4) / 4)])];
  all.hum = [8, (e) => e.hum.set(1, 0)];
  all['hum:half'] = [8, (e) => e.hum.set(0.5, 0)];
  all['hum:onoff'] = [8, (e) => { e.hum.set(1, 1); e.hum.set(0, 5); }];
  all.alarm = [16, (e) => { e.alarm.set(true, 0.1); e.alarm.set(false, 12.1); }];
  for (const tr of TRACKS) if (tr !== 'none') all[`music:${tr}`] = [20, (e) => { e.music.play(tr, 0); e.music.pump(0, 20); }];
  all['music:layers'] = [40, (e) => {
    e.music.play('game', 0); e.music.pump(0, 12);
    e.music.setMood('suspicion', 12); e.music.pump(12, 20);
    e.music.setMood('chase', 20); e.music.pump(20, 28);
    e.music.setMood('calm', 28); e.music.pump(28, 40);
  }];
  // The moments where something is switched while other things play: these must not click.
  all['mix:paused'] = [12, (e) => {
    e.hum.set(1, 0); e.alarm.set(true, 0.2); e.music.play('game', 0); e.music.setMood('chase', 0); e.music.pump(0, 12);
    fly(e, 0, 12, () => [drone('orderly', 'chase', 0.7)]);
    e.mix.paused(true, 4); for (const t of [5, 6, 7]) e.sfx.play('uiMove', t); e.mix.paused(false, 8);
  }];
  all['mix:caught'] = [9, (e) => {
    e.hum.set(1, 0); e.music.play('game', 0); e.music.setMood('chase', 0); e.music.pump(0, 9); e.alarm.set(true, 0.2); e.alarm.set(false, 3);
    fly(e, 0, 3, () => [drone('orderly', 'chase', 1)]); e.drones.update([], 3); e.sfx.play('caught', 3);
  }];
  all['mix:moods'] = [10, (e) => fly(e, 0, 10, (t) => [drone('orderly', MOODS[Math.floor(t / 2)]!, 0.9)])];
  all['mix:handover'] = [16, (e) => {
    e.hum.set(1, 0); e.hum.set(0, 2); e.hum.set(1, 4); e.hum.set(0, 6);
    e.music.play('title', 0); e.music.pump(0, 7); e.music.play('game', 7); e.music.pump(7, 11); e.sfx.play('reactorStart', 11); e.music.play('escape', 11); e.music.pump(11, 16);
  }];
  // Everything at once with every slider at the top: the limiter has to hold.
  all.worst = [14, (e) => {
    e.mix.volumes(loudVolumes, 0);
    e.hum.set(1, 0); e.alarm.set(true, 0.5); e.music.play('game', 0); e.music.setMood('chase', 0); e.music.pump(0, 14);
    fly(e, 0, 14, () => [0, 1, 2, 3].map((i) => ({ ...drone(i % 2 ? 'porter' : 'orderly', 'chase'), id: `d${i}`, pan: i / 2 - 0.75 })));
    ['moodChase', 'crane', 'zoneUp', 'doorManual', 'reactorStart', 'blackout', 'caught'].forEach((id, i) => e.sfx.play(id as SfxId, 1 + i * 1.6));
    for (let t = 0.3; t < 14; t += 0.28) e.sfx.play('stepRun', t);
  }];
  return all;
}

/** Whole tracks, by bare name: seconds to play. */
const FULL: Partial<Record<TrackId, number>> = { title: 130, game: 90, escape: 136, surface: 56, blackout: 44 };
const kept = new Map<string, AudioBuffer>();
async function get(name: string): Promise<AudioBuffer> {
  let b = kept.get(name);
  if (!b) {
    const c = catalogue()[name], whole = FULL[name as TrackId];
    if (!c && !whole) throw new Error(`No sound called ${name}`);
    b = c ? await render(...c) : (await perform(name as TrackId, whole!)).buffer;
    kept.set(name, b);
  }
  return b;
}
async function renderAll(only?: string): Promise<Record<string, Report>> {
  const out: Record<string, Report> = {};
  for (const name of Object.keys(catalogue())) if (!only || new RegExp(only).test(name)) out[name] = measure(await get(name));
  return out;
}
/** Loudness over time, one number per `step` seconds. */
async function curve(name: string, step = 1, laptop = false): Promise<number[]> {
  const b = await get(name), k = [0, 1].map((c) => weigh(laptop ? small(b.getChannelData(c)) : b.getChannelData(c)));
  return [...windows(k, step)].map((v) => Math.round((-0.691 + 10 * Math.log10(Math.max(1e-12, v))) * 10) / 10);
}

/** Waveform over spectrogram (40 Hz to 16 kHz, 80 dB) for a list of sounds. `from:to` trims, e.g. "alarm@0:3". */
async function draw(names: string[], w = 340, h = 190): Promise<number> {
  document.body.className = 'plotting';
  const host = document.getElementById('plots')!;
  host.replaceChildren();
  host.style.gridTemplateColumns = `repeat(auto-fill, ${w}px)`;
  for (const spec of names) {
    const [name, trim] = spec.split('@') as [string, string?];
    const b = await get(name), d = b.getChannelData(0), m = measure(b);
    const [from, to] = trim ? trim.split(':').map(Number) as [number, number] : [0, Math.min(b.duration, m.dur + 0.15)];
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d')!, top = 56, a0 = Math.floor(from * RATE), span = (to - from) * RATE;
    g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7fe3dc';
    const scale = 0.96 / Math.max(0.001, m.peak);
    for (let x = 0; x < w; x++) {
      let lo = 0, hi = 0;
      for (let i = Math.floor(a0 + (x / w) * span); i < a0 + ((x + 1) / w) * span; i++) { const v = d[i] ?? 0; if (v < lo) lo = v; if (v > hi) hi = v; }
      g.fillRect(x, top / 2 - (hi * scale * top) / 2, 1, Math.max(1, ((hi - lo) * scale * top) / 2));
    }
    const img = g.createImageData(w, h - top), size = 2048, cols: Float64Array[] = [];
    let max = 1e-12;
    for (let x = 0; x < w; x++) { const s = spectrum(d, Math.max(0, Math.floor(a0 + ((x + 0.5) / w) * span - size / 2)), size); cols.push(s); for (const v of s) if (v > max) max = v; }
    for (let x = 0; x < w; x++) for (let y = 0; y < h - top; y++) {
      const f = 40 * 400 ** (1 - y / (h - top)), bin = (f * size) / RATE, i = Math.floor(bin), s = cols[x]!;
      const v = s[i]! + (s[i + 1]! - s[i]!) * (bin - i), q = Math.max(0, 1 + (10 * Math.log10(v / max + 1e-12)) / 80);
      const o = (y * w + x) * 4;
      img.data[o] = 255 * Math.min(1, q ** 3 * 1.3); img.data[o + 1] = 255 * q ** 1.8; img.data[o + 2] = 255 * Math.min(1, q ** 1.1 * 0.8); img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, top);
    g.fillStyle = '#8e9aa3'; g.font = '9px monospace';
    for (const f of [100, 1000, 10000]) g.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, 2, top + (1 - Math.log(f / 40) / Math.log(400)) * (h - top) + 3);
    const fig = document.createElement('figure'), cap = document.createElement('figcaption');
    cap.textContent = `${spec}  ${from}-${to.toFixed(2)}s  pk ${m.peak}`;
    fig.append(cv, cap);
    host.append(fig);
  }
  return names.length;
}
/** Three minutes of busy play: running, doors, drones changing their minds, alarms coming and going. */
const busy = (e: Engine, t: number): void => {
  const beat = Math.round(t / (128 * 40 / RATE)), mood = (['patrol', 'suspicious', 'search', 'chase', 'return'] as const)[Math.floor(t / 5) % 5]!;
  if (beat % 3 === 0) e.sfx.play('stepRun', t);
  if (beat % 47 === 0) e.sfx.play((['door', 'doorClose', 'moodChase', 'moodSearch', 'zoneUp', 'zoneDown', 'boltLand', 'machine'] as const)[Math.floor(beat / 47) % 8]!, t, { pan: 0.4 });
  e.hum.set(Math.floor(t / 9) % 2, t);
  e.alarm.set(mood === 'chase', t);
  e.music.setMood(mood === 'chase' ? 'chase' : mood === 'patrol' ? 'calm' : 'suspicion', t);
  e.drones.update([0, 1, 2].filter((i) => Math.floor(t / 13) % 3 !== i).map((i) => ({ ...drone(i ? 'porter' : 'orderly', mood, 0.6), id: `d${i}` })), t);
};

/**
 * Can the warnings be heard? Each one, at the distance it usually comes from, against what is usually playing.
 * `over` is its loudest tenth of a second against the rest of the mix at that moment, in decibels, ducking left out,
 * so the real margin is a little better. `band` is the same for the best single octave: above about 5 it stands out.
 */
async function warnings(): Promise<Record<string, Record<string, { over: number; band: number }>>> {
  const run = (e: Engine, t: number): void => { if (Math.round(t * 1000 / 53) % 5 === 0) e.sfx.play('stepRun', t); };
  const scenes: Record<string, [TrackId, (e: Engine, t: number) => void]> = {
    sneaking: ['game', (e, t) => { e.hum.set(1, t); e.drones.update([drone('orderly', 'patrol', 0.5)], t); }],
    chased: ['game', (e, t) => {
      e.hum.set(1, t); e.alarm.set(true, t); e.music.setMood('chase', t); run(e, t);
      e.drones.update([{ ...drone('orderly', 'chase', 0.8, 1, 0.3), id: 'a' }, { ...drone('orderly', 'chase', 0.6, 1, -0.5), id: 'b' }], t);
    }],
    escaping: ['escape', (e, t) => { e.hum.set(1, t); run(e, t); e.drones.update([drone('orderly', 'patrol', 0.5)], t); }],
  };
  const calls = { moodSuspicious: 0.67, moodSearch: 0.67, moodChase: 1, camera: 0.7, caught: 1 } satisfies Partial<Record<SfxId, number>>;
  const at = 6, from = at * RATE, chans = (b: AudioBuffer): Float32Array[] => [0, 1].map((c) => b.getChannelData(c).subarray(from, from + RATE));
  const octaves = (d: Float32Array, i: number): number[] => {
    const s = spectrum(d, i, 4096), out = new Array<number>(7).fill(1e-9);
    s.forEach((p, k) => { const o = Math.floor(Math.log2((k * RATE) / 4096 / 110)); if (o >= 0 && o < 7) out[o]! += p; });
    return out;
  };
  const alone: Record<string, Float32Array[]> = {}, out: Record<string, Record<string, { over: number; band: number }>> = {};
  for (const [id, gain] of Object.entries(calls)) alone[id] = chans(await render(8, (e) => e.sfx.play(id as SfxId, at, { gain })));
  for (const [name, [track, act]] of Object.entries(scenes)) {
    const bed = chans((await perform(track, 8, act)).buffer), rest = windows(bed.map(weigh), 0.1);
    const row: Record<string, { over: number; band: number }> = out[name] = {};
    for (const [id, c] of Object.entries(alone)) {
      const w = windows(c.map(weigh), 0.1), top = w.indexOf(Math.max(...w)), a = octaves(c[0]!, top * 4800), b = octaves(bed[0]!, top * 4800);
      const ten = (r: number): number => Math.round(100 * Math.log10(r)) / 10;
      row[id] = { over: ten(w[top]! / rest[top]!), band: ten(Math.max(...a.map((v, i) => v / b[i]!))) };
    }
  }
  return out;
}
Object.assign(window, { renderAll, curve, draw, soak, warnings });

// ------------------------------------------------------------ listening

const audio = new Audio();
Object.assign(window, { audio });
const $ = (id: string): HTMLElement => document.getElementById(id)!;
function button(host: HTMLElement, text: string, run: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = text;
  b.addEventListener('click', () => { audio.unlock(); run(); });
  host.append(b);
  return b;
}
function choice(host: HTMLElement, names: readonly string[], start: string, pick: (n: string) => void): void {
  const all = names.map((n) => button(host, n, () => { all.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === n))); pick(n); }));
  all.forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === start)));
}
function slider(host: HTMLElement, name: string, min: number, max: number, start: number, set: (v: number) => void): void {
  const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('output');
  Object.assign(i, { type: 'range', min: String(min), max: String(max), step: '0.01' });
  i.value = String(start);
  o.value = start.toFixed(2);
  i.addEventListener('input', () => { audio.unlock(); o.value = Number(i.value).toFixed(2); set(Number(i.value)); });
  l.append(name, i, o);
  host.append(l);
}

$('unlock').addEventListener('click', () => audio.unlock());
for (const id of IDS) button($('sfx'), id, () => audio.play(id));
choice($('tracks'), TRACKS, 'none', (n) => audio.music(n as TrackId));
choice($('moods'), ['calm', 'suspicion', 'chase'], 'calm', (n) => audio.mood(n as MoodId));
slider($('place'), 'hum', 0, 1, 0, (v) => audio.hum(v));
choice($('place'), ['alarm off', 'alarm on'], 'alarm off', (n) => audio.alarm(n === 'alarm on'));
choice($('place'), ['playing', 'paused'], 'playing', (n) => audio.paused(n === 'paused'));

const live = { near: 0, pan: 0, awake: 1, type: 'orderly' as DroneVoice['type'], mood: 'patrol' as DroneMood };
choice($('drone'), ['orderly', 'porter'], live.type, (n) => { live.type = n as DroneVoice['type']; });
choice($('drone'), MOODS, live.mood, (n) => { live.mood = n as DroneMood; });
$('drone').append(document.createElement('br'));
slider($('drone'), 'near', 0, 1, 0, (v) => { live.near = v; });
slider($('drone'), 'pan', -1, 1, 0, (v) => { live.pan = v; });
slider($('drone'), 'awake', 0, 1, 1, (v) => { live.awake = v; });
const frame = (): void => { audio.drones(live.near > 0 ? [{ id: live.type, ...live }] : []); requestAnimationFrame(frame); };
frame();

const vol = { master: 0.8, music: 0.7, effects: 0.9 };
for (const k of ['master', 'music', 'effects'] as const) slider($('volumes'), k, 0, 1, vol[k], (v) => { vol[k] = v; audio.volumes(vol); });
$('stop').addEventListener('click', () => { audio.music('none'); audio.alarm(false); audio.hum(0); live.near = 0; });
