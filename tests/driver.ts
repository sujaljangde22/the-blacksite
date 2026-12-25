import { ROOMS } from '../src/content/rooms';
import { newState } from '../src/core/state';
import type { GameEvent } from '../src/core/types';
import { World, type PlayerInput } from '../src/core/world';
import { Bot, type Driver } from '../dev/bot';

/** Steps the simulation directly. With drones off, only the locks and puzzles are tested. */
export class Headless implements Driver {
  readonly game: World;
  readonly events: { at: number; room: string; e: GameEvent }[] = [];
  readonly bot: Bot;
  constructor(private readonly drones: boolean, relaxed = false) {
    this.game = new World(ROOMS, { fresh: newState() }, { relaxed });
    this.bot = new Bot(this);
    this.bot.careful = drones;
    this.clear();
  }
  private clear(): void { if (!this.drones) { this.game.drones = []; this.game.cameras = []; } }
  world(): World { return this.game; }
  closeOverlay(): void { /* nothing is open without a screen */ }
  tick(input: PlayerInput): void {
    const g = this.game;
    g.step(input, 1 / 60);
    for (const e of g.drain()) {
      this.events.push({ at: g.state.stats.time, room: g.room.id, e });
      if (e.type === 'room') g.enter(e.to, e.spawn);
    }
    this.clear();
  }
  moods(): string { return this.events.flatMap(({ at, room, e }) => (e.type === 'mood' ? [`${room} ${at.toFixed(0)}s ${e.mood}`] : e.type === 'cameraSpotted' ? [`${room} ${at.toFixed(0)}s CAMERA`] : [])).join(' | '); }
}
