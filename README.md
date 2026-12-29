# The Blacksite

A top-down stealth escape game that runs in the browser. You wake in an underground facility that is short of power. Every room is split into zones, and a power panel decides which zones are lit. Lit zones have working doors, machines and lights, and the machines that hunt you. Dark zones have none of that, but you can only see a few steps ahead.

## Run it

You need Node 22.18 or later in the 22 line, or Node 24.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173.

To make a finished copy in `dist/` (this runs the tests first). Any web server can host it, from any folder:

```bash
npm run build
```

```bash
npm run preview
```

The game needs a keyboard and a current browser with WebGL. It says so if either is missing.

## Controls

| Action | Key |
| --- | --- |
| Move | WASD or arrow keys |
| Sneak, silent | Space |
| Run, loud | Shift |
| Use | E |
| Throw a bolt | Hold Q to aim, let go to throw |
| Wrist device: items, logs, map | Tab or I |
| Pause | Esc or P |

All keys can be changed in Settings. Settings also has a Relaxed option, where drones take longer to notice you and the escape has an extra minute.

## Good to know

- The game saves when you enter a room and when you use a power panel. It keeps one save, in the browser. If the browser blocks storage you can still play, but the save is gone when the page closes.
- There are ten logs, one hidden room and two endings.
- All art and sound is made by the code when the game starts. There are no image or audio files.

## For developers

| Folder | What is in it |
| --- | --- |
| `src/core` | The rules: movement, light, sight, drones, power, saving. No drawing, so it runs in tests |
| `src/content` | The five rooms, the logs, items and objectives, as plain data |
| `src/art`, `src/entities`, `src/render` | Pixel art, moving things, lighting and effects |
| `src/audio` | Sound and music, made with the Web Audio API |
| `src/scenes`, `src/ui` | Screens and menus |
| `dev` | Preview pages for art, light, sound and menus, and a bot that plays the game |

`npm test` runs the rule tests, the room checks and complete automatic play-throughs on both routes, sneaking past live drones.

```bash
node tools/print-room.ts lab
```

prints a room as text with any layout problems.
