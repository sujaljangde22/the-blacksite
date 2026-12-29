import type { GameState } from '../core/types';
import { LOGS_FOR_BLACKOUT } from '../core/config';

/** The one line at the top of the screen. */
export function objective(s: GameState): string {
  const has = (f: GameState['flags'][number]) => s.flags.includes(f);
  if (has('liftHere') && s.logs.length >= LOGS_FOR_BLACKOUT) return 'Take the lift, or use the lobby panel';
  if (has('liftHere')) return 'Get into the lift';
  if (has('liftCalled')) return 'Hide until the lift comes';
  if (has('restarted')) return s.room === 'lift' ? 'Call the lift' : 'Get to the lift, by the Laboratory';
  if (s.visited.includes('reactor')) {
    const left = [
      ...(has('primed') ? [] : ['prime pumps']),
      ...(s.zones.core ? [] : ['light the Core']),
      ...(s.zones.cold ? [] : ['light the Cold Store']),
    ];
    return left.length ? `Reactor: ${left.join(', ')}` : 'Start the reactor in the Core';
  }
  if (has('linked')) return s.items.includes('card2') ? 'The lift needs the reactor. Enter it from the Loading Bay' : 'Keycard II opens the reactor. It is in the evidence cage';
  if (s.visited.includes('security')) return 'Link the power grid in the Control Room';
  if (s.visited.includes('storage')) return has('crane') ? 'Get through the Cold Store to Security' : 'Move the container off the Cold Store door';
  if (s.items.includes('card1')) return s.zones.ward ? 'Leave through the Storage door' : 'The Storage door has no power. Try the panel in the hall';
  return 'Find a way out. The Storage door needs a keycard';
}
