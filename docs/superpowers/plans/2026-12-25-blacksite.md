# THE BLACKSITE Implementation Plan

> Executed as a parallel swarm at the owner's request ("swarm it, do not stop, make everything"). Each task owns its own files. The lead owns the contracts, the simulation and integration.

**Goal:** A finished, polished browser stealth game matching the approved design.

**Architecture:** `core/` is a complete, Phaser-free simulation (`World`). Content is plain data. Phaser views only draw what the simulation reports, so whole play-throughs run headless in tests. The parts talk only through `src/core/types.ts` and `src/contracts.ts`.

**Tech stack:** Phaser 3.90.0, TypeScript 5.9, Vite 8, Vitest 5. Dev only: playwright-core driving the installed Chrome.

**Spec:** `docs/superpowers/specs/2026-12-25-blacksite-design.md`

## Global constraints

- 480x270 canvas, whole-number scaling, nothing blurred. 16 px tiles, wall faces two tiles tall, player 16x24.
- Only the 32 colours in `src/art/palette.ts`, including light and interface.
- Cyan = usable or calm, amber = suspicious, red = alarm. Never as decoration. Every state also differs in shape and sound.
- No smooth gradients, glow halos or glowing borders. Light falls in hard steps with dithered edges.
- All art and sound original and generated in code. No asset files, no web fonts, no network requests.
- `core/` and `content/` never import Phaser.
- Player-facing text: plain, short, sentence case, no exclamation marks, straight quotes, no dashes other than hyphens.
- 60 fps at 1080p on integrated graphics.
- Workers edit only the files they own. A contract that seems wrong is reported to the lead, not changed. Workers never run git.

## Review focus

1. Power cut while standing in a doorway: the player must never be inside a solid tile.
2. Tab hidden or a long frame: the simulation must not tunnel through walls or skip a catch. Step is capped and subdivided.
3. Damaged or old save data: Continue must not appear, and the game must not crash.
4. Keys held while an overlay opens or the window loses focus: the player must stop, not keep walking.
5. Caught, time up, room change and overlay opening in the same moment: only one of them may win.

## Tasks

| # | Task | Owns | Done when |
|---|---|---|---|
| 1 | Simulation (lead) | `src/core/*` | Unit tests pass; a scripted bot finishes the game headless |
| 2 | Rooms A: lab, lift, checks, solver | `src/content/rooms/lab.ts`, `lift.ts`, `src/content/check.ts`, `src/content/solver.ts`, `tests/rooms.test.ts`, `tests/solver.test.ts`, `tools/print-room.ts` | Checks pass; solver proves never stuck, always finishable |
| 3 | Rooms B: storage, security, reactor | `src/content/rooms/storage.ts`, `security.ts`, `reactor.ts` | Same checks pass |
| 4 | Actors | `src/art/actors.ts`, `src/entities/actors.ts`, `dev/actors.*` | Every state visible in the dev page at 4x |
| 5 | Environment | `src/art/tiles.ts`, `src/art/decor.ts`, `src/art/objects.ts`, `src/entities/RoomView.ts`, `dev/tiles.*` | Sample room and all decor and objects drawn |
| 6 | Light and effects | `src/render/*`, `dev/light.*` | Lit, dark, cones, rotor and wipe visible in the dev page |
| 7 | Sound | `src/audio/*`, `dev/audio.*` | Every SfxId, voice and track renders to non-silent, unclipped audio |
| 8 | Interface | `src/ui/*`, `src/scenes/*` except `Game.ts` and `Boot.ts`, `dev/ui.*` | Every screen works against a mock |
| 9 | Integration (lead) | `src/main.ts`, `src/scenes/Boot.ts`, `src/scenes/Game.ts`, `src/input/*`, `src/entities/index` wiring | Both endings reached by playing the real game |
| 10 | Polish and full test (lead) | all | Design section 10, step 7 |

## Room contract (tasks 2 and 3)

Rooms are about 60x34 tiles (lift about 40x26). Ids below are exact: the simulation, solver and other rooms refer to them. Extra lockers, bins, debris, machines, decor and lights are the author's choice.

**lab** — zones `ward`, `test`. The hall between them is unzoned.
- Spawns: `start` (in the ward, beside a bed), `from-storage`, `from-hatch` (hall), `from-lift`.
- `panel-lab` (hall, group lab). Hall to ward `lab-ward-door` and hall to test wing `lab-test-door`: manual doors.
- `lab-office`: door, zone test. The office holds `card1`, `log02`, a locker and the duct exit.
- `duct-ward` (ward, fanZone ward) and `duct-office` (office, fanZone ward), paired. Glass debris covers the floor in front of `duct-office`.
- `lab-storage`: door, zone ward, card1, crossRoom, with exit to storage `from-lab`.
- `lab-lift`: door off the hall, zone lobby, crossRoom, with exit to lift `from-lab`. The start should let the player see it early.
- `hatch-lab` (hall): hatch to security `from-hatch`.
- `log01` in the ward. Drone `orderly-lab` (test). An extra `escapeOnly` orderly in the ward.

**storage** — zones `bay`, `cold`. The night office is unzoned.
- Spawns: `from-lab`, `from-security`, `from-reactor`.
- `storage-lab`: door, zone ward, card1, crossRoom, exit to lab `from-storage`. `panel-storage` is right beside it.
- `bolts-1`: bolts pickup before the crane, plus a bin. `crane`: switch, zone bay, on a raised platform area with `wedge`.
- `container`: blocks the only floor way to `storage-cold`, a door with zone cold.
- Cold store: `log03` in a small guarded office area, `duct-cold` (fanZone cold) paired with security `duct-check`.
- `storage-security`: door, zone cold, code log03, crossRoom, keypadSide = the storage side, exit to security `from-storage`.
- `storage-reactor`: door in the bay, zone bay, card2, crossRoom, exit to reactor `from-storage`.
- `night-mag`: maglock, zones bay and cold, hiding the night office with `fuse`, `log09`, and one warm lamp that is a light with zone null.
- `log04` in the bay. Orderlies `orderly-bay-1`, `orderly-bay-2` (bay), `orderly-cold` (cold).

**security** — zones `check`, `control`.
- Spawns: `from-storage`, `from-hatch`.
- `security-storage`: door, zone cold, crossRoom, no code, exit to storage `from-security`. `duct-check` (fanZone cold) paired with `duct-cold`, near it.
- `panel-security-a` at the entrance and `panel-security-b` in the control room, both group security.
- `laser`: fills the only corridor from checkpoint to control room, zone check. `term-laser`: terminal laser, zone check, on the entrance side, in view of a camera.
- `control-door`: manual door after the lasers. `term-grid`: terminal grid, zone control.
- `cage-door`: door, zone check, holding `card2`. On the entrance side of the lasers.
- `hatch-security` near the entrance, entrance side: hatch to lab `from-hatch`.
- `log05` in the checkpoint, `log06` in the control room. Cameras `cam-1`, `cam-2` (check). `porter-check` (check). `orderly-control` (control).

**reactor** — zones `pump`, `core`. The airlock is unzoned.
- Spawn `from-storage`. `reactor-storage`: door, zone bay, card2, crossRoom, exit to storage `from-reactor`. `panel-reactor` in the airlock.
- Airlock to pump hall `pump-door`: manual. `term-pump`: terminal pump, zone pump. Switches `valve1`, `valve2`, `valve3`, zone null, spread around the pump hall.
- `core-door`: manual, pump hall to core. `reactor-switch`: switch reactor, zone core. `coreVessel` in the middle with a rotor light on it (zone core).
- `log07` in the pump hall, `log08` in the core. Orderlies `orderly-pump-1`, `orderly-pump-2` (pump). Porters `porter-pump`, `porter-core`. Camera `cam-pump`.

**lift** — zone `lobby`.
- Spawn `from-lab`. `lift-lab`: door, zone lobby, crossRoom, exit to lab `from-lift`. `panel-lift`.
- `lift-call`: switch liftCall, zone lobby. `lift`: the lift doors. `log10`. At least three hiding places and good cover, because this is the last stand.
- `orderly-lobby` (lobby) and one `escapeOnly` porter.
