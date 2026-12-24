import type { PanelObj, RoomId, ZoneId } from '../core/types';

export interface ZoneInfo { id: ZoneId; room: RoomId; name: string }
export const ZONES: ZoneInfo[] = [
  { id: 'ward', room: 'lab', name: 'Ward' },
  { id: 'test', room: 'lab', name: 'Test Wing' },
  { id: 'bay', room: 'storage', name: 'Loading Bay' },
  { id: 'cold', room: 'storage', name: 'Cold Store' },
  { id: 'check', room: 'security', name: 'Checkpoint' },
  { id: 'control', room: 'security', name: 'Control Room' },
  { id: 'pump', room: 'reactor', name: 'Pump Hall' },
  { id: 'core', room: 'reactor', name: 'Core' },
  { id: 'lobby', room: 'lift', name: 'Lift Lobby' },
];
export const ZONE_IDS = ZONES.map((z) => z.id);
export const zoneName = (id: ZoneId): string => ZONES.find((z) => z.id === id)!.name;

export const ROOM_NAMES: Record<RoomId, string> = {
  lab: 'Laboratory', storage: 'Storage', security: 'Security', reactor: 'Reactor', lift: 'Lift Lobby',
};

/** Zones a panel controls before the grid is linked. Empty = the panel is dead until then. */
export const PANEL_GROUPS: Record<PanelObj['group'], ZoneId[]> = {
  lab: ['ward', 'test'], storage: ['bay', 'cold'], security: ['check', 'control'], reactor: [], lift: [],
};
export const FEEDS_UNLINKED = 1;
export const FEEDS_LINKED = 3;

/** Power at the start of a new game. */
export const START_ZONES: Record<ZoneId, boolean> = {
  ward: false, test: true, bay: false, cold: false, check: true, control: false, pump: false, core: false, lobby: false,
};
