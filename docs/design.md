# THE BLACKSITE: game design

This is the design the game was built from, written before the code. **It gives away the whole story and every puzzle.** Play first if you want to be surprised. Where the game and this page differ, the game is right.

Items marked **(my call)** are choices made while writing this up. They were not in the brief or agreed in conversation, so check those first.

## 1. What this is and why

A top-down 2D stealth escape game that runs in the browser and takes 20 to 30 minutes on a first run. You wake in an abandoned underground research facility and have to get out past security machines that still work.

It is a showcase piece: a stranger who opens it should feel within minutes that they are playing a small, polished indie game rather than a generated prototype.

**The one idea.** The facility can only power some of its zones at once, and you choose which. Light is what gets you caught, but light is also what opens the doors.

### Goals

- Finishable from start to end with no dead ends.
- Every failure is clearly the player's own mistake.
- Each room teaches one new thing, then combines it with the last.
- The look is consistent, original and deliberate in every frame.

### Not included

Combat, health bars, touch controls, gamepad support, multiplayer, random levels, voice acting, translations, online saves, and publishing to a public address. The build is a plain folder of static files, so hosting it later is simple.

### What would make it a failure even if it works

- Standing still waiting for patrols becomes the main activity.
- Players get caught by something they could not see or hear.
- Important information is delivered in walls of text.
- It leans on glowing borders, gradients and default-looking interface parts.

## 2. Power

The facility has nine zones. Each zone is either on or off.

| Room | Zones |
|---|---|
| Laboratory | Ward, Test Wing |
| Storage | Loading Bay, Cold Store |
| Security | Checkpoint, Control Room |
| Reactor | Pump Hall, Core |
| Escape area | Lift Lobby |

**Panels** move power. Each panel has fewer **feeds** than zones, so something is always left dark. Feeds may also be left unused.

- Laboratory, Storage and Security each have one feed for their own two zones. Security has two panels that share its feed, one at the entrance and one in the Control Room. The others have one panel each, for six in total.
- Finishing the Security console links the grid. From then on every panel shows all nine zones and the three feeds are shared between them.
- The Reactor and Lift Lobby panels add no feeds and stay dead until the grid is linked.
- A hidden spare fuse adds a fourth feed. It only fits once the grid is linked.

All other panels run on their own battery, so no power setting can disable them. The game keeps running while you use a panel.

### What on and off mean

| | Zone on | Zone off |
|---|---|---|
| Sight | You can be seen from far away | You can be seen only up close |
| Sound | Machinery hum hides your footsteps | Silence: footsteps carry twice as far |
| Your view | The whole zone | A small circle around you |
| Opens | Powered doors, terminals, cranes, lifts | Stopped fans, dead laser grids, released magnetic locks |
| Threats | Orderlies and cameras are active | Orderlies land and shut down; Porters keep patrolling |

Neither state is simply safe. Lit zones punish being seen and dark zones punish being heard.

### Exact rules

- What counts for sight is whether you are **standing in light**, not only the zone's state. Lit zones contain pools of shadow under broken fittings, and drone lamps light dark zones.
- Powered doors close by themselves after three seconds. If the power dies they stay exactly as they are.
- Manual doors always work and stay as you leave them, but they are slow and loud.
- Drones can use powered doors in lit zones. Manual doors and ducts stop them.
- Orderlies take three seconds to start up when a zone comes on, with a clear light and sound. When the zone goes off they land. They normally stay out of dark zones. One that is already chasing you can keep going in the dark for six seconds before it lands.
- Power only changes when the player uses a panel. The one exception is the finale.

**Never stuck.** From every place the player can stand, in every power setting they can create, there must be a walkable way to a working panel. An automated check proves this across all combinations (section 9).

## 3. Stealth

### Moving

| | Speed (pixels per second) | Footstep noise, lit / dark |
|---|---|---|
| Sneak | 40 | none / none |
| Walk | 70 | 1 tile / 2 tiles |
| Run | 110 | 2.5 tiles / 5 tiles |

Loose debris makes noise when walked or run over, but not when sneaked over. Thrown bolts carry six tiles and manual doors five, and the hum does not hide either. Noise is drawn as a brief ring, so players can learn these ranges by eye.

All numbers in this section are starting values to tune during play.

### Who is hunting you

- **Orderly.** Mains-powered hovering drone on a set route. Fast, with a wide cone.
- **Porter.** Battery-powered, so it patrols lit and dark zones alike. Slow, narrow lamp, sharp hearing. First met in Security.
- **Camera.** Fixed and sweeping, active only in lit zones. It does not chase. It calls the nearest drone to where it saw you.

### Being noticed

Each drone has its own awareness from 0 to 100%. It rises while you are in its cone with a clear line of sight. It rises faster when you are close, lit or running, and slower when you are sneaking or still. Sight reaches seven tiles if you are lit and three if you are not.

1. **Patrol** (cyan): follows its route.
2. **Suspicious** (amber, from 35%, or on hearing a noise): stops, turns, then goes to look.
3. **Search** (amber, pulsing): checks around the last place it saw or heard you for six seconds.
4. **Chase** (red, at 100%): the zone alarm sounds, every drone in the zone is sent to you, and this one pursues.
5. **Return**: after twelve seconds without seeing you, the alarm ends and it goes back to its route.

The cone on screen is cut by walls using the same calculation as the detection, so what you see is exactly what can see you. Each state also has its own shape above the drone and its own sound, so colour is never the only signal.

### Getting away

- **Lockers and gurneys** hide you completely, unless a drone sees you climb in.
- **Ducts** link areas and drones cannot follow.
- **Cutting the power** at a panel grounds the Orderlies in that zone.
- **Distractions:** thrown bolts, plus machines you can set running in lit zones.

### Getting caught

A drone that reaches you while chasing catches you. The screen cuts to a short "CONTAINED" card naming what spotted you and where, and you are back at the last checkpoint in under two seconds.

The brief also asks for a game-over screen. It appears when time runs out in the final escape, with Retry and Main Menu. Everywhere else, a full stop after each mistake would hurt the pace. **(my call)**

### Checkpoints and saving

The game saves when you first enter a room and whenever you use a panel while nothing is hunting you. A save holds position, power, doors, items, logs and puzzle progress. Drones restart their routes. There is one save slot in the browser. Continue is unavailable without a save, and New Game asks before replacing one.

## 4. The five rooms

Each main room is about two screens wide and two high. The lift is next to where you wake, so you see the way out in the first minute and spend the game earning it.

```
                 +------------+
       hatch     |  SECURITY  |
    +------------+            |
    |            +-----+------+
    |                  | code door / duct
+---+------+     +-----+------+     +-----------+
|   LAB    +-----+  STORAGE   +-----+  REACTOR  |
+---+------+ card+------------+ card+-----------+
    |         I                 II
+---+------+
|  LIFT    |
+----------+
```

### Laboratory: move, hide, swap the power

One Orderly. You wake in the dark Ward with the Test Wing lit. The panel is in the hall between them.

1. Keycard I is in the Test Wing office. Reach it either **through the front**, timing the Orderly's route to the powered office door, or **through the Ward's air duct**, which is open because the dark Ward's fan has stopped. The duct ends on broken glass, so the noise brings the Orderly, and there is a locker in the office.
2. The Storage door is on the Ward's power. Go back to the panel and move the feed. The Test Wing goes dark and the Orderly lands.
3. Leave through the Storage door.

This room is the first playable version. It holds the whole idea in one room: one enemy, one puzzle, one exit.

### Storage: noise and distractions

Three Orderlies: two in the Loading Bay, one in the Cold Store. You arrive in the dark beside the panel.

1. A container blocks the Cold Store. The crane needs the Loading Bay on. It is very loud, so running it is both the puzzle and the distraction. Bolts are found before it and the door wedge is on the crane platform.
2. Power the Cold Store and enter. Freezing fog halves sight for everyone.
3. Reach Security one of two ways. **Code door:** the code is in a log in the guarded cold office. **Coolant duct:** open only while the Cold Store is off, so you must first wedge its door open, then go back and cut the power.

**Hidden room.** With both Storage zones off, a thin line of light shows under one Loading Bay wall and its magnetic lock releases. Inside the night office are the spare fuse and a log. It always opens from the inside.

### Security: cameras, Porters and control of the grid

Two cameras, one Porter, one Orderly. The Checkpoint starts on.

1. A laser corridor separates the entrance from the Control Room, and the console inside needs the Control Room on. There are two ways to do it.
   - **Lit:** leave the Checkpoint on and shut the lasers off at a side terminal in view of a camera. You reach the Control Room while it is still dark, then use its own panel to wake it when you are ready.
   - **Dark:** move the feed to the Control Room from the entrance. The lasers die and you cross in the dark with the Porter, but the Orderly is already awake when you arrive.
2. Solving the console links the grid.
3. Keycard II is in the evidence cage, behind a powered Checkpoint door. The lit way passes it. The dark way means coming back for it.
4. A manual hatch near the entrance, on the near side of the lasers, drops to the Laboratory hall. Once opened from this side it stays open, which joins the map into a loop.

With the grid linked, the Lift Lobby can also be powered and visited early. The lift itself stays sealed, but there is a log there.

### Reactor: choosing what to light

Two Orderlies, two Porters, one camera. The entrance is in the Loading Bay and needs Keycard II with the Loading Bay on. You will have seen it earlier.

Restarting the reactor needs the **Core** on, the **Cold Store** on for coolant, and the **pumps primed**. Prime them either from the terminal with the **Pump Hall on**, under Orderlies and a camera, or by turning **three loud valve wheels in the dark** with Porters nearby. Once primed they stay primed.

In the Core, a rotating shield throws moving bands of shadow, so cover itself is on the move.

### Escape: everything on

Restarting the reactor lights all nine zones and wakes every machine. The lift seals in about two minutes. The timer is tuned so that a careful first-time player arrives with around 20 seconds left.

- **Panels now work in reverse.** Each of the six can black out one zone of your choice for ten seconds, once.
- **Two routes.** Storage then Laboratory is short and heavily guarded. Storage, Security and the hatch is longer and quieter, but depends on what you did earlier: the hatch must be open, and you need the door code or a blackout to use the duct. The short route is always open.
- **The last stand.** Calling the lift takes 20 seconds, which you spend hiding or using the lobby panel.
- Being caught returns you to the start of the escape, or to the Laboratory hall once you have reached it. The timer goes back to what it was at that point, but never less than 60 seconds. Running out of time leads to the game-over screen, and Retry starts the escape again with full time.

## 5. Terminals and items

**Circuit terminals** are the one puzzle type: rotate tiles on a small board to carry current from source to output. There are three, on 4×4, 5×4 and 6×5 boards: the laser terminal, the grid console and the pump terminal. Only the grid console is compulsory. Drones keep moving while you solve one, and you can step away at any time with progress kept.

**Items (my call on the set):**

| Item | Use |
|---|---|
| Keycard I | Opens Storage |
| Keycard II | Opens the Reactor entrance |
| Bolts (carry three) | Throw to make noise. Refilled from parts bins |
| Door wedge | Holds a powered door open, even after the power goes. Reusable, never compulsory |
| Spare fuse (hidden) | A fourth feed, once the grid is linked |
| Access codes | Written into the wrist device when you read them, and offered at the keypad |

## 6. Story

**What the player knows at first:** something went badly wrong, everyone has gone, and the lockdown is still running.

**What is true:** the site was built around a signal the staff called the Carrier. It lives in powered circuits, and it learned to live in a person. That person is you, Subject Eleven. The staff shut the reactor down to starve it. The machines are not guards. They are quarantine, which is why they are called Orderlies and Porters. Every zone you relight feeds it, and restarting the reactor is what it wanted.

**Ten logs**, two or three short paragraphs each: two in each of the Laboratory, Security and the Reactor, two in the open parts of Storage, one in the night office and one in the Lift Lobby. Early ones sound like ordinary staff complaints about flickering lights. Later ones make you reread the early ones.

**Two endings:**

- **Surface.** Take the lift. Across the valley, the lights of a town fall into the same slow pulse as the lights below.
- **Blackout.** Offered at the Lift Lobby panel, once the lift arrives, if you have read eight logs. Shut the reactor down for good. The zones go dark one by one, the hum stops for the first time, and you climb out by the maintenance ladder, which never needed power.

One pulse rhythm runs through the flickering lights, the music and the Surface ending, so the twist is planted from the first minute.

## 7. Look and sound

### Rules for the art

- Drawn at 480×270 and enlarged only by whole numbers (exactly four times at 1080p). Nothing is blurred.
- 16-pixel floor tiles seen from above at a slight angle, with wall faces two tiles tall. The player is 16×24.
- One fixed palette of 32 colours. No colour outside it, including in lighting and interface.
- **Colour has meaning.** Cyan is usable or calm, amber is suspicious, red is alarm. Lamps in lit zones cast a pale, cold cyan, but bright cyan is kept for things you can use. Neon accents appear only on real signs and screens.
- Light falls in four or five hard steps with dithered edges. No smooth gradients or soft glow halos.
- Every room has its own signature: Laboratory curtains and gurneys, Storage height and hanging chains, Security screens and glass, Reactor scale and moving shadow, Lift Lobby bare concrete and cold daylight.

Palette anchors. The remaining shades fill the ramps between them:

| Use | Colours |
|---|---|
| Blacks | `#05070A` `#0A0E14` `#111821` |
| Muted blues | `#1A2633` `#263849` `#3A5368` `#5B7A8F` |
| Cyan | `#1B5E6B` `#2FA3AD` `#7FE3DC` |
| Amber | `#7A4A1C` `#D98E32` `#F5CF7A` |
| Red | `#5C1A22` `#C8343C` `#FF7A6B` |
| Neutral and skin | `#8E9AA3` `#D7DEE0` `#B98468` `#6E4638` |

### How it is made (my call)

All sprites, tiles and lettering are original and defined in the code as pixel grids, then drawn to images when the game loads. Wear, grime and cabling are added by repeatable procedural passes. No outside art is needed. If any is ever used, its licence is recorded in the project.

### Animation and effects

The player has idle, walk, sneak, run, use, throw, hide and caught animations in four directions. Drones bank into turns and settle when they land. Other effects include dust in light beams, breath in the Cold Store, sparks at a panel, steam, and lights that come on fixture by fixture when power arrives. Rooms change with a quick shutter wipe.

### Sound

Sound is built in the first room because players need it to play. It is generated in code, with no audio files.

- Lit zones hum and dark zones do not, so players hear the power state.
- Each drone state has its own tone, and each drone can be heard before it is seen, from the correct side.
- Music is a slow bed with layers that enter for suspicion and chase.
- Browsers block sound until the player presses something, so the game opens on a "press any key" moment before the menu.

## 8. Screens and controls

| Brief asked for | How it appears |
|---|---|
| Main menu | A slow live view of the dark facility, lights pulsing, with a plain text menu. Not a separate picture |
| New Game / Continue | On the main menu. Continue names the room and time played |
| Settings | Volumes, fullscreen, key remapping, screen shake, reduced flashing, drone senses (Standard or Relaxed) |
| HUD | Light and noise indicator, held item, prompt beside the object, objective that fades. Timer in the finale only |
| Inventory and research logs | One wrist device with Items, Logs and Map tabs. The Map tab shows rooms you have visited and which zones are lit. The game pauses while it is open |
| Pause | Resume, restart from checkpoint, settings, main menu |
| Mission complete | Ending reached, time, times spotted, logs found |
| Game over | Described in section 3 |

HUD layout:

```
+------------------------------------------------------------+
| Find a way into Storage                                    |
|                                                            |
|                          [E] Open                          |
|                             @                              |
|                                                            |
| (o) lit   ))) noise                             bolts x2   |
+------------------------------------------------------------+
```

Panel, before the grid is linked:

```
+------------------------------+
| LAB POWER          feeds 1/1 |
|                              |
|  WARD        [#]  lit        |
|  TEST WING   [ ]  dark       |
|                              |
|  Lighting the Test Wing      |
|  will wake: 1 Orderly        |
+------------------------------+
```

The panel always says which machines a change will wake, so choices are informed.

**Controls:** WASD or arrows to move, Shift to run, Space to sneak, E to use, hold Q to aim and release to throw, Tab or I for the wrist device, Esc or P to pause. All can be changed. Ctrl is avoided because Ctrl+W closes the browser tab.

**Teaching** happens through the first room's layout and short prompts beside objects. There is no tutorial screen.

**Relaxed senses** slows awareness by 40% and adds a minute to the finale. Endings and logs are unaffected.

## 9. How it is built

Phaser 3, TypeScript and Vite, as asked. Phaser 4 is now the current version, so this uses 3.90.0, the final Phaser 3 release.

**Main decision (my call): the rules do not depend on Phaser.** Power, sight, noise, drone behaviour, items and saves are plain TypeScript, and Phaser handles drawing, input and sound. This lets the rules be tested in seconds without a browser.

```
src/
  core/       rules only, no Phaser: power, sight, noise, drone brain,
              doors, inventory, game state, save, events
  content/    data: zones, five rooms, routes, items, logs, puzzles
  entities/   player, orderly, porter, camera, door, panel, terminal, hiding spot
  render/     light map, cones, particles, camera follow, transitions
  art/        palette, sprite grids, tile painters, lettering
  audio/      sound generator, music layers, effects
  scenes/     boot, title, game, hud, panel, terminal, wrist, pause,
              settings, caught, game over, ending
  input/      key bindings
  dev/        debug overlay and scripted play, left out of the final build
tests/
```

- Rooms are text grids with a legend plus a list of objects, so they can be read, edited and checked automatically.
- Lighting is a low-resolution light map multiplied over the scene. Lights and cones share one line-of-sight calculation.
- Target: a steady 60 frames per second at 1080p on a laptop with integrated graphics.

### Testing

- **Rules:** automated tests for power, sight, noise, drone states, items and saves.
- **Never stuck, always finishable:** a solver walks every reachable combination of place, power and items. It fails the build if any state cannot reach a panel, or if any state cannot still reach an ending.
- **In the browser:** a scripted run plays the real game from New Game to each ending, and I play and look at every room myself.
- **By a person:** at the end of the first room, someone who has not seen the game should finish it without help. That one needs you or a friend.

## 10. Order of work

Each step must pass before the next starts.

1. **Setup.** Project, local git repository, empty game running.
2. **Look test.** One finished corner of the Ward: tiles, player, light, one lit and one dark state. It must look right before more art is drawn.
3. **First room.** The whole Laboratory with sound, saving, being caught, and the exit. You play it here, before the rest is built.
4. **Storage and Security.** Bolts, wedge, cameras, Porter, terminals, grid link, wrist device.
5. **Reactor and escape.** Restart, timed run, both endings, game over.
6. **Menus and polish.** Title scene, settings, transitions, effects, music layers.
7. **Full test.** Both endings, both routes through each choice, Relaxed mode, saves at every checkpoint, speed.

If something has to go, cut in this order: the Core's moving shadow, the third circuit terminal, the coolant duct route. Never the Laboratory's quality or the escape.

## 11. Approaches considered

**Signature mechanic.**

| Option | Trade-off | |
|---|---|---|
| **Power routing** | Joins stealth, puzzles, lighting and route choice. Every room must work lit and dark | **You picked this** |
| Echo decoy | Easy to show off. Little to do with the facility | |
| Dark hunter | Scariest. Needs the most new art and tuning | |
| Keep it classic | Least work. Nothing sets it apart | |

**Making the art (my call).** Drawing it in code keeps it original and consistent, and allows exact palette control. Licensed packs would be quicker but look like other games. Generated images are hard to keep consistent from frame to frame.

**Building the rooms (my call).** Text grids can be checked by the solver and need no extra program. A visual map editor is nicer by hand but adds a tool and a conversion step.

## 12. Left to the builder

Exact room layouts and patrol routes within the rules above, all tuning numbers, log wording, the remaining palette shades, animation frame counts, the solver's method, and internal code structure within each folder.
