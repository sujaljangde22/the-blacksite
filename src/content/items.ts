import type { ItemId } from '../core/types';
export interface ItemInfo { name: string; use: string }
export const ITEMS: Record<ItemId | 'bolts', ItemInfo> = {
  card1: { name: 'Keycard I', use: 'Opens the door to Storage.' },
  card2: { name: 'Keycard II', use: 'Opens the reactor entrance in the Loading Bay.' },
  wedge: { name: 'Door wedge', use: 'Use it on an open powered door. The door stays open, even with the power off.' },
  fuse: { name: 'Spare fuse', use: 'A fourth feed for the power panels, once the grid is linked.' },
  bolts: { name: 'Loose bolts', use: 'Hold the throw key to aim, let go to throw. Drones go to look at the noise.' },
};
