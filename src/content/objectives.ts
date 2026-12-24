import type { GameState } from '../core/types';

/** The one line at the top of the screen. */
export function objective(s: GameState): string {
  const has = (f: GameState['flags'][number]) => s.flags.includes(f);
  if (has('liftHere')) return 'Get into the lift';
  if (has('liftCalled')) return 'Stay alive until the lift comes';
  if (has('restarted')) return s.room === 'lift' ? 'Call the lift' : 'Get to the lift, beside the Ward';
  if (s.visited.includes('reactor')) {
    const left = [
      ...(has('primed') ? [] : ['prime the pumps']),
      ...(s.zones.core ? [] : ['light the Core']),
      ...(s.zones.cold ? [] : ['light the Cold Store for coolant']),
    ];
    return left.length ? `Restart the reactor: ${left.join(', ')}` : 'Start the reactor in the Core';
  }
  if (has('linked')) return s.items.includes('card2') ? 'Open the reactor entrance in the Loading Bay' : 'Take the reactor keycard from the evidence cage';
  if (s.visited.includes('security')) return 'Link the power grid in the Control Room';
  if (s.visited.includes('storage')) return has('crane') ? 'Get through the Cold Store to Security' : 'Clear the way into the Cold Store';
  if (s.items.includes('card1')) return s.zones.ward ? 'Leave through the Storage door' : 'The Storage door needs the Ward lit';
  return 'Find a way out of the Laboratory';
}
