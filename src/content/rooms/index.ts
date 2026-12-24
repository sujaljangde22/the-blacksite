import type { RoomContent } from '../../contracts';
import { lab } from './lab';
import { storage } from './storage';
import { security } from './security';
import { reactor } from './reactor';
import { lift } from './lift';

export const ROOMS: RoomContent = { lab, storage, security, reactor, lift };
