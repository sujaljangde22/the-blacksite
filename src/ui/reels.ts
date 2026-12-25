// The two ending scenes, painted by hand in code.
import type { SfxId } from '../contracts';
import type { Paint } from './paint';

type Play = (id: SfxId, o?: { gain?: number; pan?: number; rate?: number }) => void;
export interface Reel {
  /** Seconds before the results form comes up. */
  length: number;
  textY: number;
  lines: { at: number; hold: number; text: string }[];
  draw(p: Paint, t: number, dt: number, play: Play, calm: boolean): void;
}
export function surfaceScene(): Reel {
  return { length: 24, textY: 246, lines: [
    { at: 2.4, hold: 3.6, text: 'The lift opens on cold air and wet grass.' },
    { at: 6.6, hold: 3.8, text: 'Across the valley, a town is still awake.' },
    { at: 11.2, hold: 3.8, text: 'Its lights flicker. Then they find a rhythm.' },
    { at: 15.6, hold: 3.6, text: 'Slow. About one every four seconds.' },
    { at: 20, hold: 3.6, text: 'You did not leave alone.' },
  ], draw: (p) => { p.rect(0, 0, 480, 270, 'ink'); } };
}
export function blackoutScene(named: boolean): Reel {
  return { length: 26, textY: 246, lines: [
    { at: 1, hold: 4, text: 'You pull the last feed.' },
    { at: 10, hold: 3.4, text: 'The hum stops. You had never heard it stop.' },
    { at: 14.2, hold: 3.8, text: 'Ninety metres. It needs no power and it never has.' },
    { at: 19, hold: 2.6, text: 'It is quiet now.' },
    { at: 22.2, hold: 3.4, text: named ? 'Your name is Mara Teale.' : 'You do not know your name yet. There is time.' },
  ], draw: (p) => { p.rect(0, 0, 480, 270, 'ink'); } };
}
