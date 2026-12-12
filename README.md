[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/sudah-lah/prism-hedge/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/sudah-lah/prism-hedge/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# PRISM HEDGE — a fox, three hedge depths, one glowing way out

A complete, original maze game for make.fun's "Make the best maze game" bounty ($100).
You are a small fox in a prism-glass hedge garden. Each of the three depths is a
fresh seeded maze: find the brass key hidden down a wrong turning, open the prism
gate on the true route, gather star-seeds from the dead ends, dodge the crystal
sentries that patrol (and chase), and reach the EXIT portal — against the clock,
with every step counted.

## How to play

- **WASD / arrow keys** — run the corridors.
- **Click a corridor** — the fox pathfinds there (A*); the dotted route shows the way.
- **Shift / Space** — dash (short burst, watch the dash meter).
- **1 / 2 / 3** on the title — Sprout, Explorer or Thorn difficulty. **N** — new seed.
- **P / Esc** — pause. **M** — mute. **R** — restart the run. **Enter** — start.

## What matters

- **A complete maze game** — a maze you can see, a golden EXIT portal worth finding
  (its beacon and compass arrow keep it findable), a map that fills in as you explore,
  and a run that is timed and step-counted from the first corridor to the final grade.
- **Fun and depth** — three depths that grow (21×15 → 25×17 → 29×19) and darken,
  locked prism gates whose keys hide off the true route, star-seeds that reward dead
  ends, sentries that patrol then chase, hearts, a dash, and a wrong turn that costs
  time, steps and score. Finish for a grade: S, A, B or C.
- **Feel** — smooth fox movement with a wagging tail, fog that lifts as you walk,
  particles on every pickup, screen shake when a sentry catches you, and fully
  synthesized WebAudio sound (chimes, gates, a win arpeggio) — no audio files.
- **Look** — emerald hedges with leaf speckle and prism crystals, stone paths,
  flowers in the corridors, and a palette per depth that always keeps the exit gold.
- **Original** — the garden, fox, sentries, names, art and sounds are made for this
  game; nothing is copied from a commercial game. Zero dependencies, fully offline.

## Files

- `game/index.html` — the page; `game/src/` is split by one clear job each:
  `config` (depths, difficulties, palettes), `random` (seeded RNG),
  `maze` (generation, BFS and A* pathfinding), `audio` (synthesized sound),
  `input` (keyboard and mouse), `world` (run state, movement, sentries, scoring),
  `render` (every frame: maze, fog, minimap, HUD, panels), `shots` (screenshot
  scenes), `main` (bootstrap and loop).
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the output
  and writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — four renders of the game itself, taken in headless Chromium.
- `serve.ts` — serves `game/` locally for play-testing.

## Play it

```sh
node serve.ts
# open the printed local address in a desktop browser
```

Screenshot scenes (used only to take the entry's screenshots):
`?shot=cover`, `?shot=run`, `?shot=vault`, `?shot=win`.
