// The two sounds that belong to a place rather than to a moment: the mains hum and the alarm.
import { db, note } from './kit';
import { type Mix, ease } from './mix';

/**
 * Mains hum, ballast buzz and a little moving air. Silent at 0. Breathes on the story pulse.
 * It is plain when the power comes on, then sinks back as the ear gets used to it, and its colour wanders over
 * half a minute or so, so an hour of it is never one held note.
 */
export class Hum {
  private readonly level: GainNode;
  private readonly tone: BiquadFilterNode;
  private now = -1;

  constructor(mix: Mix, t: number) {
    const k = mix.kit;
    this.level = k.gain(0, mix.world);
    const breathe = k.gain(0.78, this.level);
    mix.pulse.connect(k.gain(0.22, breathe.gain));

    this.tone = k.filter('lowpass', 300, 0.5, breathe);
    mix.pulse.connect(k.gain(110, this.tone.frequency));
    // Loads elsewhere in the building coming and going. The rates share no beat with the pulse or each other.
    for (const [f, d] of [[1 / 13.7, 170], [1 / 31.3, 210]] as const) k.osc('sine', f, k.gain(d, this.tone.detune)).start(t);
    k.osc('sine', 1 / 22.9, k.gain(0.1, breathe.gain)).start(t);
    // Two supplies a hair apart, so the hum turns over slowly instead of standing still.
    k.osc('mains', 50, k.gain(0.75, k.pan(-0.25, this.tone))).start(t);
    k.osc('mains', 50.04, k.gain(0.2, k.pan(0.8, this.tone))).start(t);

    // Tubes: the top of the buzz, flickering with slow noise.
    const tubes = k.gain(0.05, breathe);
    k.noise('brown', k.gain(0.07, tubes.gain), 0.35).start(t);
    k.osc('sawtooth', 100, k.filter('bandpass', 2350, 0.8, tubes)).start(t);
    k.osc('sawtooth', 100.13, k.filter('bandpass', 3700, 1.2, k.gain(0.5, tubes))).start(t);

    k.noise('pink', k.filter('bandpass', 310, 0.5, k.gain(0.16, breathe))).start(t);
  }
  set(level: number, t: number): void {
    const v = Math.max(0, Math.min(1, level));
    if (Math.abs(v - this.now) < 0.004 && !(v === 0 && this.now > 0)) return;
    // Power dies faster than it gathers.
    const tau = v < this.now ? 0.09 : 0.2;
    this.now = v;
    const full = v ** 1.35 * db(-21);
    ease(this.level.gain, full, t, tau);
    if (v > 0) this.level.gain.setTargetAtTime(full * db(-4), t + 6, 9);
    ease(this.tone.frequency, 320 + 1500 * v, t, tau);
  }
}

/** A low horn on a turning mount, two notes a falling third apart, the machines' lullaby made enormous. */
export class Alarm {
  private on: { out: GainNode; nodes: AudioScheduledSourceNode[] } | null = null;
  private dying: { out: GainNode; at: number }[] = [];
  constructor(private readonly mix: Mix) {}

  set(on: boolean, t: number): void {
    if (on === (this.on !== null)) return;
    if (!on) {
      const { out, nodes } = this.on!;
      this.on = null;
      ease(out.gain, 0, t, 0.35);
      for (const n of nodes) n.stop(t + 2.4);
      this.dying.push({ out, at: t + 2.5 });
      return;
    }
    const k = this.mix.kit;
    const out = k.gain(0, this.mix.alert);
    out.connect(k.gain(0.3, this.mix.hall));
    // Unmistakable for the first turn of the horn, then a little further back so it can go on for a while.
    ease(out.gain, db(-14.5), t, 0.05);
    out.gain.setTargetAtTime(db(-17), t + 2.2, 1.2);

    // Turning away: quieter, duller and to the side.
    const pan = k.pan(0, out);
    const swing = k.gain(0.72, pan);
    const horn = k.filter('lowpass', 1050, 0.9, swing);
    // The rest of the building steps back for the first call.
    this.mix.duck('music', db(-8), t, 1.4, 1.6);
    this.mix.duck('world', db(-6), t, 1.2, 1.4);
    const nodes: AudioScheduledSourceNode[] = [];
    const lfo = (f: number, depth: number, to: AudioParam, late = 0): void => {
      const o = k.osc('sine', f, k.gain(depth, to));
      o.start(t + late);
      nodes.push(o);
    };
    lfo(0.25, 0.6, pan.pan);
    lfo(0.5, 0.26, swing.gain, 0.35);
    lfo(0.5, 420, horn.frequency, 0.35);

    const hot = k.drive(2, horn);
    // The bark of the horn's throat: a narrow band above the music, which also carries on small speakers.
    const throat = k.filter('bandpass', 1750, 2.4, k.gain(5, swing));
    hot.connect(throat);
    const high = note(27), low = note(24);
    for (const [ratio, g, kind] of [[1, 0.5, 'reed'], [0.5, 0.42, 'sawtooth'], [1.006, 0.34, 'sawtooth']] as const) {
      const o = k.osc(kind, (ratio * (high + low)) / 2, k.gain(g, hot));
      // The motor takes a moment to change note.
      const step = k.gain((ratio * (high - low)) / 2, o.frequency);
      const lag = k.filter('lowpass', 7, 0.5, step);
      const flip = k.osc('square', 0.5, lag);
      flip.start(t); o.start(t);
      nodes.push(flip, o);
    }
    this.on = { out, nodes };
  }
  sweep(t: number): void {
    this.dying = this.dying.filter((d) => {
      if (d.at > t) return true;
      d.out.disconnect();
      return false;
    });
  }
}
