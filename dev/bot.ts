// Plays the game by walking and pressing keys, never by editing state. Used headless in tests and in the browser.
import { findPath } from '../src/core/nav';
import { footprint } from '../src/core/solid';
import { BOARDS, isSolved, sides } from '../src/core/circuit';
import { TILE, type GameEvent, type RoomId, type ZoneId } from '../src/core/types';
import { NO_INPUT, type PlayerInput, type World } from '../src/core/world';
import { cross, DT, DT_RUN } from './stealth';

/** One tick of time. The headless driver steps the world itself; the browser driver waits for a frame. */
export interface Driver { world(): World; tick(input: PlayerInput): Promise<void> | void; closeOverlay(): void }

/** Turn settings that solve a board: depth-first over paths from the source. */
export function solution(id: keyof typeof BOARDS): number[] {
  const board = BOARDS[id], turns = [...board.start], dirs = [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]] as const;
  const go = (i: number, enter: number, seen: Set<number>): boolean => {
    if (board.kinds[i] === 'sink') return true;
    for (const q of board.kinds[i] === 'source' ? [0] : [0, 1, 2, 3]) {
      const keep = turns[i]; turns[i] = q;
      const open = sides(board, turns, i);
      if (!enter || open & enter) for (const [bit, dx, dy, back] of dirs) {
        const x = (i % board.w) + dx, y = Math.floor(i / board.w) + dy, j = y * board.w + x;
        if (!(open & bit) || bit === enter || x < 0 || y < 0 || x >= board.w || y >= board.h || seen.has(j) || board.kinds[j] === 'empty' || (board.kinds[j] === 'sink' && back !== 8)) continue;
        if (go(j, back, new Set([...seen, j]))) return true;
      }
      turns[i] = keep;
    }
    return false;
  };
  const s = board.kinds.indexOf('source');
  if (!go(s, 0, new Set([s])) || !isSolved(board, turns)) throw new Error(`no solution for ${id}`);
  return turns;
}

export class Bot {
  log: string[] = [];
  events: GameEvent[] = [];
  /** When true, every walk is planned around what the drones and cameras will see. */
  careful = false;
  /** Seconds to stay unseen on arrival, for things that take a moment. */
  linger = 1;
  /** Run when planning, for the escape. */
  hurry = false;
  constructor(private readonly d: Driver) {}
  get w(): World { return this.d.world(); }
  private fail(why: string): never {
    const p = this.w.player;
    throw new Error(`${why} [in ${this.w.room.id} at ${(p.x / TILE).toFixed(1)},${(p.y / TILE).toFixed(1)}, focus ${this.w.focus?.obj.id ?? 'none'} "${this.w.focus?.text ?? ''}", over ${this.w.over}]\n${this.log.slice(-8).join('\n')}`);
  }
  async wait(seconds: number, input: Partial<PlayerInput> = {}): Promise<void> {
    for (let t = 0; t < seconds * 60; t++) await this.d.tick({ ...NO_INPUT, ...input });
  }
  async until(what: string, f: () => boolean, limit = 30): Promise<void> {
    for (let t = 0; t < limit * 60; t++) { if (f()) return; await this.d.tick(NO_INPUT); }
    this.fail(`waited too long for ${what}`);
  }
  private get tile(): [number, number] { return [Math.floor(this.w.player.x / TILE), Math.floor(this.w.player.y / TILE)]; }
  /** Follow a path nobody will see. Tries again from wherever it is if the plan goes stale. */
  private async sneakTo(goals: [number, number][], stay: number, most = 6): Promise<boolean> {
    const room = this.w.room.id;
    for (let tries = 0; tries < most; tries++) {
      const w = this.w;
      if (w.room.id !== room || w.over) return true;
      const plan = cross(w, this.tile, goals, { stay, margin: tries < 3 ? 8 : 2, run: this.hurry });
      if (!plan.ok) { await this.wait(1); continue; }
      for (const [x, y] of plan.path) {
        const gx = (x + 0.5) * TILE, gy = (y + 0.5) * TILE;
        for (let k = 0; k < Math.round((this.hurry ? DT_RUN : DT) * 60); k++) {
          const p = this.w.player, dx = gx - p.x, dy = gy - p.y;
          if (this.w.room.id !== room || this.w.over) return true;
          await this.d.tick({ ...NO_INPUT, run: this.hurry, mx: Math.abs(dx) > 1 ? Math.sign(dx) : 0, my: Math.abs(dy) > 1 ? Math.sign(dy) : 0 });
        }
      }
      const [x, y] = this.tile;
      if (goals.some(([a, b]) => a === x && b === y)) return true;
    }
    if (this.w.room.id !== room || this.w.over) return true;
    if (most < 6) return false;
    return this.fail(`no unseen way to ${goals.map((g) => g.join()).join(' or ')}`);
  }
  /** Walk to a tile. Stops early on a room change. */
  async walk(tx: number, ty: number, how: Partial<PlayerInput> = {}): Promise<void> {
    if (this.careful && !how.run) { await this.sneakTo([[tx, ty]], 0.25); return; }
    const room = this.w.room.id, goal = { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
    for (let tries = 0; tries < 60 * 60; ) {
      const w = this.w, p = w.player;
      if (w.room.id !== room || w.over) return;
      const path = findPath(w.grid.w, w.grid.h, (x, y) => !w.grid.solid(x, y), p, goal);
      if (!path) this.fail(`no way to ${tx},${ty}`);
      const last = path[path.length - 1];
      if (path.length <= 1 && Math.hypot(last.x - p.x, last.y - p.y) < 3) return;
      const next = path.length > 1 && Math.hypot(path[0].x - p.x, path[0].y - p.y) < 5 ? path[1] : path[0];
      const dx = next.x - p.x, dy = next.y - p.y;
      await this.d.tick({ ...NO_INPUT, ...how, mx: Math.abs(dx) > 1 ? Math.sign(dx) : 0, my: Math.abs(dy) > 1 ? Math.sign(dy) : 0 });
      tries++;
    }
    this.fail(`took too long to reach ${tx},${ty}`);
  }
  /** Stand next to something so that it is what E would act on. */
  async approach(id: string, how: Partial<PlayerInput> = {}): Promise<void> {
    const w = this.w, o = w.room.objects.find((q) => q.id === id) ?? this.fail(`no object ${id}`);
    const r = footprint(o), spots: [number, number, number][] = [];
    for (let y = r.y - 2; y <= r.y + r.h + 1; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) {
      if (w.grid.solid(x, y)) continue;
      const path = findPath(w.grid.w, w.grid.h, (a, b) => !w.grid.solid(a, b), w.player, { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });
      if (path) spots.push([x, y, path.length]);
    }
    spots.sort((a, b) => a[2] - b[2]);
    if (spots.length === 0) this.fail(`cannot reach ${id}`);
    for (const [x, y] of spots.slice(0, 8)) {
      if (this.careful && !how.run) await this.sneakTo([[x, y]], this.linger); else await this.walk(x, y, how);
      if (this.w.over) return;
      const cx = (r.x + r.w / 2) * TILE, cy = (r.y + r.h / 2) * TILE, p = this.w.player;
      const dx = cx - p.x, dy = cy - p.y;
      await this.wait(0.06, Math.abs(dx) > Math.abs(dy) ? { mx: Math.sign(dx), sneak: true } : { my: Math.sign(dy), sneak: true });
      await this.wait(0.05);
      if (this.w.focus?.obj.id === id) return;
    }
    this.fail(`standing by ${id} but it is not in focus`);
  }
  async use(id: string, text?: string, how: Partial<PlayerInput> = {}): Promise<void> {
    await this.approach(id, how);
    const f = this.w.focus ?? this.fail(`nothing to use at ${id}`);
    if (!f.ok) this.fail(`${id} refused: ${f.text}`);
    if (text && f.text !== text) this.fail(`${id} offers "${f.text}", expected "${text}"`);
    this.log.push(`${this.w.room.id}: ${f.text} (${id}) at ${this.w.state.stats.time.toFixed(0)}s`);
    await this.d.tick({ ...NO_INPUT, use: true });
    await this.wait(0.35);
  }
  /** Open a door and go through it to a tile, or into the next room. */
  async through(id: string, to: [number, number] | RoomId, how: Partial<PlayerInput> = {}): Promise<void> {
    const door = this.w.room.objects.find((o) => o.id === id);
    if (door?.kind !== 'door') this.fail(`${id} is not a door`);
    const exit = typeof to === 'string' ? this.w.room.objects.filter((o) => o.kind === 'exit' && o.to === to).map(footprint)[0] ?? this.fail(`no exit to ${to}`) : null;
    const goal: [number, number] = exit ? [exit.x + Math.floor(exit.w / 2), exit.y + Math.floor(exit.h / 2)] : (to as [number, number]);
    for (let i = 0; ; i++) {
      if (this.w.objState(id).open < 0.6) {
        this.linger = 3; await this.use(id, 'Open', how); this.linger = 1;
        await this.until(`${id} to open`, () => this.w.objState(id).open >= 0.6, 3);
      }
      if (!this.careful || how.run) { await this.walk(goal[0], goal[1], how); break; }
      // Wait for a gap; the door may close again meanwhile.
      if (await this.sneakTo([goal], 0, 1)) break;
      if (i > 20) this.fail(`no gap to get through ${id}`);
    }
    if (exit) await this.until(`arrival in ${to}`, () => this.w.room.id === to && !this.w.over, 8);
  }
  /** From inside a closed-off space: open its door and slip out to something in one go. */
  async outTo(door: string, id: string, text?: string): Promise<void> {
    // It may still be closing from the way in.
    await this.until(`${door} to close`, () => this.w.objState(door).open < 0.6, 6);
    for (let i = 0; ; i++) {
      if (this.w.objState(door).open < 0.6) { await this.use(door, 'Open'); await this.until(`${door} to open`, () => this.w.objState(door).open >= 0.6, 3); }
      if (!this.careful) break;
      const o = this.w.room.objects.find((q) => q.id === id)!, r = footprint(o), spots: [number, number][] = [];
      for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) if (!this.w.grid.solid(x, y)) spots.push([x, y]);
      if (await this.sneakTo(spots, this.linger, 1)) break;
      if (i > 25) this.fail(`no gap to get from ${door} to ${id}`);
      await this.wait(1);
    }
    await this.use(id, text);
  }
  async power(panel: string, on: ZoneId[]): Promise<void> {
    await this.use(panel, 'Use power panel');
    const v = this.w.panel(panel);
    for (const z of v.zones) if (z.on && !on.includes(z.id)) this.w.toggleZone(panel, z.id);
    for (const z of on) if (!this.w.state.zones[z] && !this.w.toggleZone(panel, z)) this.fail(`panel refused ${z}`);
    this.d.closeOverlay();
    this.log.push(`  power: ${on.join(', ') || 'nothing'}`);
    await this.wait(1);
  }
  /** During the escape: put one zone in the dark for ten seconds. */
  async blackout(panel: string, z: ZoneId): Promise<void> {
    await this.use(panel, 'Use power panel');
    if (!this.w.toggleZone(panel, z)) this.fail(`panel refused to black out ${z}`);
    this.d.closeOverlay();
    this.log.push(`  blackout: ${z}`);
  }
  async solve(id: string): Promise<void> {
    // Find a moment with enough quiet to work in.
    this.linger = 6;
    await this.use(id, 'Use terminal');
    this.linger = 1;
    const t = this.w.terminal(id), want = solution(t.terminal);
    for (let i = 0; i < want.length; i++) for (let k = 0; k < 4 && this.w.terminal(id).turns[i] !== want[i] && !this.w.terminal(id).solved; k++) { this.w.turnTile(id, i); await this.wait(0.05); }
    if (!this.w.terminal(id).solved) this.fail(`${id} not solved`);
    this.d.closeOverlay();
    await this.wait(0.2);
  }
  /** Get into a hiding place until everything nearby has calmed down. Only when drones matter. */
  async layLow(id: string, atLeast = 1): Promise<void> {
    if (!this.careful) { await this.wait(atLeast); return; }
    const keep = this.linger; this.linger = 0;
    const o = this.w.room.objects.find((q) => q.id === id)!, r = footprint(o);
    const spots: [number, number][] = [];
    for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) if (!this.w.grid.solid(x, y)) spots.push([x, y]);
    this.careful = false; // Speed matters more than being unseen for a second.
    await this.use(id, 'Hide');
    this.careful = true; this.linger = keep;
    await this.wait(atLeast);
    await this.until('calm', () => !this.w.alarm && this.w.drones.every((d) => !d.active || d.mood === 'patrol'), 60);
    // Get out when nobody is looking this way.
    for (let i = 0; i < 40; i++) {
      const plan = cross(this.w, spots[0], spots, { stay: 1.5, limit: 1 });
      if (plan.ok) break;
      await this.wait(0.5);
    }
    await this.d.tick({ ...NO_INPUT, use: true });
    await this.wait(0.25);
  }
  async read(id: string): Promise<void> { await this.use(id, 'Read'); this.d.closeOverlay(); await this.wait(0.2); }
}
