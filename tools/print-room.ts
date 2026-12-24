// Prints a room as text, with every problem the checker finds.
//   node tools/print-room.ts lab               structure, objects, decor, routes
//   node tools/print-room.ts lab light         brightness of each tile with every zone on
//   node tools/print-room.ts lab light ward    only the ward and the emergency lights on
import { registerHooks } from 'node:module';

// src/ uses imports without extensions, which plain Node does not resolve on its own.
registerHooks({
  resolve(spec, ctx, next) {
    return next(spec.startsWith('.') && !/\.\w+$/.test(spec) ? `${spec}.ts` : spec, ctx);
  },
});

const [id = 'lab', mode = 'plan', only] = process.argv.slice(2);
const { RoomMap, brightness, checkContract, checkRoom, decorDef, decorRect, lightShare } = await import('../src/content/check.ts');
const { footprint } = await import('../src/core/solid.ts');
const room = (await import(`../src/content/rooms/${id}.ts`))[id];
const map = new RoomMap(room);

const LETTER: Record<string, string> = {
  door: 'D', panel: 'P', terminal: 'T', switch: 'S', machine: 'M', pickup: 'k', bin: 'B', log: 'l', hide: 'H', duct: 'V',
  laser: '=', maglock: 'G', container: 'C', hatch: 'A', debris: '%', lift: 'L', exit: 'X',
};
const decorMark = (d: { solid: boolean; opaque: boolean; layer: string }) => (d.opaque ? '@' : d.solid ? 'o' : d.layer === 'wall' ? 'w' : d.layer === 'over' ? '' : "'");

const rows: string[][] = Array.from({ length: map.h }, (_, y) => Array.from({ length: map.w }, (_, x) => (map.floor(x, y) ? '.' : map.at(x, y))));
const put = (x: number, y: number, c: string) => { if (c && map.inside(x, y)) rows[y][x] = c; };

if (mode === 'light') {
  const b = brightness(map, (l) => !only || l.zone === null || l.zone === only).sum;
  map.each(map.all, (i, x, y) => {
    if (map.floor(x, y)) put(x, y, map.opaque[i] ? '@' : map.solid[i] ? 'o' : b[i] >= 0.34 ? '*' : b[i] >= 0.2 ? '-' : b[i] >= 0.05 ? '.' : ' ');
  });
} else {
  for (const flat of [true, false]) for (const d of room.decor) {
    if ((decorDef(d.key).layer === 'floor') === flat) map.each(decorRect(d), (_, x, y) => put(x, y, decorMark(decorDef(d.key))));
  }
  for (const o of [...room.objects].sort((a, b) => Number(b.kind === 'debris') - Number(a.kind === 'debris'))) map.each(footprint(o), (_, x, y) => put(x, y, LETTER[o.kind]));
  for (const c of room.cameras) put(c.x, c.y, 'Y');
  room.drones.forEach((d: { route: [number, number][] }, n: number) => d.route.forEach(([x, y], i) => put(x, y, n === 0 ? String(i % 10) : String.fromCharCode(97 + ((n - 1) * 8 + i) % 26))));
  for (const s of Object.values(room.spawns) as { x: number; y: number }[]) put(s.x, s.y, '+');
}

const tens = Array.from({ length: map.w }, (_, x) => (x % 5 === 0 ? String(Math.floor(x / 10)) : ' ')).join('');
const ones = Array.from({ length: map.w }, (_, x) => (x % 5 === 0 ? String(x % 10) : '.')).join('');
console.log(`${room.id}  ${room.name}  ${map.w}x${map.h}  ${mode}${only ? ` ${only}` : ''}\n     ${tens}\n     ${ones}`);
rows.forEach((r, y) => console.log(`${y % 5 === 0 ? String(y).padStart(3) : '   '}  ${r.join('')}${y % 5 === 0 ? `  ${y}` : ''}`));
console.log(mode === 'light'
  ? '\n* lit (0.34 and up)   - nearly lit   . dim   blank dark   @ blocks light   o solid'
  : `\n@ blocks sight   o solid   ' flat   w on the wall   + spawn   Y camera   digits first drone, letters the others\n${Object.entries(LETTER).map(([k, v]) => `${v} ${k}`).join('   ')}`);

if (mode !== 'light') {
  console.log('\nObjects');
  for (const o of room.objects) { const r = footprint(o); console.log(`  ${LETTER[o.kind]} ${o.id.padEnd(18)} ${o.kind.padEnd(9)} ${r.x},${r.y} ${r.w}x${r.h}`); }
  console.log('Drones');
  for (const d of room.drones) {
    const speed = d.type === 'orderly' ? 44 : 30, pts: [number, number][] = d.pingPong ? [...d.route, ...d.route.slice(1, -1).reverse()] : d.route;
    const len = pts.reduce((t, p, i) => { const q = pts[(i + 1) % pts.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]) * 16; }, 0);
    console.log(`  ${d.id.padEnd(18)} ${d.zone}${d.escapeOnly ? ' escape only' : ''}  loop about ${(len / speed + pts.length * (d.pause ?? 0.6)).toFixed(1)} s  ${d.route.map((p: number[]) => p.join(',')).join(' > ')}`);
  }
}
console.log('Light when on');
for (const z of new Set(room.zones.map((r: { zone: string }) => r.zone)) as Set<never>) {
  const s = lightShare(map, z);
  console.log(`  ${String(z).padEnd(8)} ${s.tiles} floor tiles, ${(s.dark * 100).toFixed(0)}% in shadow, ${(s.lit * 100).toFixed(0)}% lit`);
}
const problems = [...checkContract(room), ...checkRoom(room)];
console.log(problems.length ? `\n${problems.length} problems\n${problems.map((p) => `  - ${p}`).join('\n')}` : '\nNo problems found.');
