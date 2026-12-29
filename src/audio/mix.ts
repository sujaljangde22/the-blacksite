// The mixing desk: groups, two reverbs, ducking, the pause muffle and the master limiter.
//
//   effects, drones, hum        -> world -> [duck] -> effects volume -+-> [pause dip and filter] -+-> master -> limiter -> ceiling
//   warnings, alarm             -> alert -> [duck] -> effects volume -+                           |
//   music                       -> music -> [duck] -> music volume   -+                           |
//   interface, "caught"         -> front -----------> effects volume -----------------------------+
import { Kit, PULSE, db } from './kit';

/** Slider positions the mix was balanced at (the defaults in core/settings.ts). They mean "as designed". */
const REF = { master: 0.8, music: 0.7, effects: 0.9 } as const;
const fader = (v: number, ref: number): number => (Math.max(0, Math.min(1, v)) / ref) ** 1.7;

type Group = 'world' | 'alert' | 'music';
export interface Volumes { master: number; music: number; effects: number }

export class Mix {
  readonly kit: Kit;
  readonly world: GainNode;
  /** What the player must not miss. Apart from the world, so the world can step back while it speaks. */
  readonly alert: GainNode;
  readonly music: GainNode;
  readonly front: GainNode;
  /** Reverb inputs for the world group. */
  readonly room: GainNode;
  readonly hall: GainNode;
  /** Hall reverb input for music, so the music slider also turns down its tail. */
  readonly musicHall: GainNode;
  /** -1..1 at the story pulse rate, lowest at the start of each pulse. */
  readonly pulse: BiquadFilterNode;
  /** Context time at which the current run of pulses began. */
  pulseStart: number;

  private pulseOsc: OscillatorNode;
  private readonly ducks: Record<Group, { gain: AudioParam; depth: number; until: number }>;
  private readonly worldVol: GainNode;
  private readonly musicVol: GainNode;
  private readonly frontVol: GainNode;
  private readonly master: GainNode;
  private readonly muffle: BiquadFilterNode;
  private readonly worldDip: GainNode;
  private readonly musicDip: GainNode;

  constructor(readonly ctx: BaseAudioContext, dest: AudioNode, t: number, seed?: number) {
    const k = this.kit = new Kit(ctx, seed);

    // Linear up to 0.72, then bends, and can never pass 0.93.
    const ceiling = ctx.createWaveShaper();
    const curve = new Float32Array(new ArrayBuffer(4097 * 4));
    for (let i = 0; i < 4097; i++) {
      const x = i / 2048 - 1, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.72 ? a : 0.72 + 0.21 * Math.tanh((a - 0.72) / 0.21));
    }
    ceiling.curve = curve;
    ceiling.connect(dest);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -7; limiter.knee.value = 3; limiter.ratio.value = 20;
    limiter.attack.value = 0.002; limiter.release.value = 0.14;
    // The node adds its own make-up gain; take that back out so quiet passages are untouched.
    limiter.connect(k.gain(db(-3.7), ceiling));

    // Nothing below 28 Hz is ever heard; it only eats headroom.
    this.master = k.gain(1, k.filter('highpass', 28, 0.7, limiter));
    this.muffle = k.filter('lowpass', 21000, 0.5, this.master);
    this.worldDip = k.gain(1, this.muffle);
    this.musicDip = k.gain(1, this.muffle);
    this.worldVol = k.gain(1, this.worldDip);
    this.musicVol = k.gain(1, this.musicDip);
    this.frontVol = k.gain(1, this.master);
    const world = k.gain(1, this.worldVol), alert = k.gain(1, this.worldVol), music = k.gain(1, this.musicVol);
    const duck = (g: GainNode) => ({ gain: g.gain, depth: 1, until: 0 });
    this.ducks = { world: duck(world), alert: duck(alert), music: duck(music) };
    this.world = k.gain(1, world);
    this.alert = k.gain(1, alert);
    this.music = k.gain(1, music);
    this.front = k.gain(1, this.frontVol);
    this.room = k.gain(1, k.reverb(k.room, this.world));
    this.hall = k.gain(1, k.reverb(k.hall, this.world));
    this.musicHall = k.gain(1, k.reverb(k.hall, this.music));

    this.pulse = k.filter('lowpass', 1.5, 0.5, k.gain(1));
    this.pulseStart = t;
    this.pulseOsc = this.startPulse(t);
  }

  private startPulse(t: number): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.setPeriodicWave(this.ctx.createPeriodicWave(new Float32Array([0, -1]), new Float32Array([0, 0]), { disableNormalization: true }));
    o.frequency.value = 1 / PULSE;
    o.connect(this.pulse);
    o.start(t);
    this.pulseStart = t;
    return o;
  }
  /** Begin the pulse again from here, so music that starts now lands on it. */
  restartPulse(t: number): void {
    this.pulseOsc.stop(t);
    this.pulseOsc = this.startPulse(t);
  }

  volumes(v: Volumes, t: number): void {
    ease(this.master.gain, fader(v.master, REF.master), t, 0.03);
    ease(this.musicVol.gain, fader(v.music, REF.music), t, 0.03);
    ease(this.worldVol.gain, fader(v.effects, REF.effects), t, 0.03);
    ease(this.frontVol.gain, fader(v.effects, REF.effects), t, 0.03);
  }
  /** The building goes almost silent behind the menu; the music stays, heard through a wall. */
  paused(on: boolean, t: number): void {
    ease(this.muffle.frequency, on ? 420 : 21000, t, on ? 0.09 : 0.14);
    ease(this.worldDip.gain, on ? db(-15) : 1, t, 0.12);
    ease(this.musicDip.gain, on ? db(-6) : 1, t, 0.12);
  }
  /** Pull a group down for a moment so something important is heard. A light duck never lifts a deeper one early. */
  duck(group: Group, depth: number, t: number, hold: number, release: number, attack = 0.012): void {
    const d = this.ducks[group], p = d.gain;
    if (t < d.until && depth > d.depth) return;
    d.depth = depth;
    d.until = t + hold;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(depth, t, attack);
    p.setTargetAtTime(1, t + hold, release / 3);
  }
}

/** Glide to a value with no step in the sound. */
export function ease(p: AudioParam, v: number, t: number, tau: number): void {
  p.cancelScheduledValues(t);
  p.setTargetAtTime(v, t, tau);
}

/** An eased control that ignores changes too small to hear, so per-frame calls stay cheap. */
export class Control {
  private last = Number.NaN;
  private at = -1;
  constructor(private readonly p: AudioParam, private readonly tau: number, private readonly step = 0.01) {}
  set(v: number, t: number): void {
    const small = Math.abs(v - this.last) <= Math.max(1e-5, Math.abs(this.last) * this.step);
    if (small && !(v === 0 && this.last !== 0)) return;
    if (t - this.at < 0.03 && v !== 0) return;
    this.last = v;
    this.at = t;
    ease(this.p, v, t, this.tau);
  }
}
