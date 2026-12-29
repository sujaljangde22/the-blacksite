# The Blacksite

![Title screen: The Blacksite, with part of the facility lit behind the menu](docs/images/title.png)

A stealth escape game that runs in your browser. You wake in an underground facility that is short of power. You decide which zones get it.

**[Play it now](https://sujaljangde22.github.io/the-blacksite/)** - nothing to install. You need a keyboard.

## The idea

Every room is split into zones, and a power panel can only light some of them.

| | Zone lit | Zone dark |
| --- | --- | --- |
| Doors and machines | Work | Dead |
| The drones that live there | Awake | Shut down, though some run on batteries |
| Being seen | From far away | Only up close |
| Being heard | The hum hides your steps | Your steps carry |
| What you can see | The whole zone | A few steps around you |

![At a power panel the player lights the Loading Bay. The lamps come on, a drone wakes, and the player slips past behind the shelves](docs/images/play.gif)

Light opens the way and light gets you caught. Neither is safe, so the question in every room is what to leave dark.

| | |
| --- | --- |
| ![An amber drone searching Storage after a noise](docs/images/storage.png) | ![Cameras and drones around the Security checkpoint](docs/images/security.png) |
| ![The reactor core](docs/images/reactor.png) | ![Running for the lift with the timer going](docs/images/escape.png) |

- Five linked rooms, with more than one way through most of them
- Drones that see, hear, search and chase. The cone you see is exactly what they can see
- Ten logs, one hidden room and two endings
- All art, sound and music made by the code when the game starts. There are no image or audio files in the game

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

- The game saves when you enter a room, use a power panel or pick up something important. It keeps one save, in your browser. If the browser blocks storage you can still play, but the save is gone when the page closes.
- It needs a keyboard and a current browser with WebGL. It has been tested in Chrome. Safari and Firefox should work but have not been tested yet.

## Run it yourself

You need Node 22.18 or later in the 22 line, or Node 24.

```bash
git clone https://github.com/sujaljangde22/the-blacksite.git
cd the-blacksite
npm install
npm run dev
```

Then open http://localhost:5173.

`npm run build` runs the tests and makes a finished copy in `dist/`. Any web server can host it, from any folder. `npm run preview` shows that copy.

## How it is built

[Phaser 3](https://phaser.io), TypeScript and Vite. The rules do not depend on Phaser, so the whole game can be played by tests in seconds, without a browser.

| Folder | What is in it |
| --- | --- |
| `src/core` | The rules: movement, light, sight, drones, power, saving. No drawing, so it runs in tests |
| `src/content` | The five rooms, the logs, items and objectives, as plain data |
| `src/art`, `src/entities`, `src/render` | Pixel art, moving things, lighting and effects |
| `src/audio` | Sound and music, made with the Web Audio API |
| `src/scenes`, `src/ui` | Screens and menus |
| `dev` | Preview pages for art, light, sound and menus, and a bot that plays the game |

`npm test` runs 144 tests. Among them:

- A solver tries every power setting and checks that the player can never be stuck and can always still finish.
- A bot plays the whole game on both routes, sneaking past live drones.
- Every room is checked for layout mistakes.

```bash
node tools/print-room.ts lab
```

prints a room as text with any layout problems.

The design the game was built from is in [docs/design.md](docs/design.md). It gives away the story and every puzzle, so play first.

## Licence

[MIT](LICENSE). Phaser is also under the MIT licence, copyright Phaser Studio Inc.
