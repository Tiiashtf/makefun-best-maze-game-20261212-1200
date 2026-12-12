# Lantern of the Sunken Vault

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Tiiashtf/makefun-best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Tiiashtf/makefun-best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A maze game for the [make.fun "Make the best maze game" bounty](https://make.fun/bounty/best-maze-game-20261212-1200).
You descend into a sunken vault with only a lantern: it lights a few
corridors at a time, and the **vault chart fills in as you explore**.
Sun shards hide in far dead ends — gather them all to unseal the teal
exit portal, dodge the shades that patrol the dark, and mind the
cracked snares, because every wrong turn costs time. Each run is
**timed and counted** (clock, steps, charted %, score, par), and each
depth is a larger vault with more shards, shades and snares.

## Play

Static files, no build step, no network requests:

```sh
node serve.ts          # then open http://localhost:8080
```

or serve `game/` with any static HTTP server and open `game/index.html`
in a desktop browser.

- **WASD / arrow keys** walk, **Shift** sprints
- **Mouse**: click floor you have already charted to walk there;
  right-click (or **C**) chalks an ✕ breadcrumb
- **F** flares the lantern for a wide reveal (flares are few)
- **P** pause · **R** restart · **M** mute · **H** help

The gold compass tick points at the nearest sun shard; once every
shard is held it turns teal and points at the open exit. A shade's
touch costs a heart (three end the run); a snare slows you and adds
3 seconds to the clock.

## How it is built

Plain JavaScript ES modules under `game/src/`, one job per file, no
library and no assets — every shape is drawn on canvas and every sound
is synthesised with WebAudio:

| file | job |
| --- | --- |
| `game/src/config.js` | tuning numbers, depth table, palette, scoring |
| `game/src/random.js` | seeded RNG so vaults are reproducible |
| `game/src/maze.js` | maze carving (backtracker + braiding), BFS routes, dead ends |
| `game/src/world.js` | one descent: shards, snares, shades, explored chart, counted run |
| `game/src/input.js` | keyboard + mouse, normalised for the loop |
| `game/src/audio.js` | synthesised footsteps, chimes, hisses, seal-break |
| `game/src/render.js` | lantern-lit vault, filling chart, run ledger, overlays |
| `game/src/shots.js` | deterministic screenshot scenes (`?shot=play&seed=1`) |
| `game/src/main.js` | game loop, movement/collision, shade hunting, pickups |

`main.ts` (Node 22, standard library only) hands the entry in: it copies
`game/` and `screenshots/` to `/output` (`MAKEFUN_OUTPUT_DIR` outside
the grader) and writes `dossier.json` with the kit's
`vendor/makefun-game.ts`.

## Screenshots

Real renders of the game in Chromium via the `?shot=` scenes:
title over a half-charted vault, a mid-run with the chart filling,
the unsealed exit in sight, and the descent-complete ledger.

MIT licensed — see [LICENSE](LICENSE).
