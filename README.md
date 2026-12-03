[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/rongt9161-oss/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/rongt9161-oss/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Turbo Sprout GP

An original top-down racing game for make.fun's **"Make the best racing game"** bounty:
a 3-race championship against three AI rivals on three original circuits, playable
offline in a desktop browser from the static files under `game/` — no build step, no
network, nothing loaded from outside `game/`.

## The game

| Race | Circuit | The field |
|---|---|---|
| 1 | Sprout Oval — a gentle ellipse | AI at its calmest |
| 2 | Serpent Run — a wavy, modulated loop | AI steps up |
| 3 | Peanut Circuit — a pinched loop | AI at its sharpest |

Each race is 3 laps. Points per race: 1st 10 · 2nd 6 · 3rd 4 · 4th 3. Stack up at
least 20 championship points across the three races to lift the Turbo Sprout Cup.

- Title screen, 3-2-1 countdown, results between races, final standings and the cup
- Grass is genuinely slow (lower top speed, heavy drag) — corners reward braking early
- Car-to-car collisions push both cars apart and cost speed
- Lap timing with current lap, per-lap times and best lap; live position and speedo
- Three AI rivals (Ruby, Sky, Gold) that follow the racing line and are rubber-banded
  per track, so the field stays close for the whole race

### Controls

| Key | Action |
|---|---|
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← / A, → / D | Steer |
| R | Restart current race |
| Enter | Start / next race / play again |

## Layout

- `main.ts` — the hand-in program (Node 22, standard library only): copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json` with the vendored
  library
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `game/index.html` — the page: HUD (race, lap, position, speed, lap times), canvas, panels
- `game/src/config.js` — field size, track width, laps, points table
- `game/src/logic.js` — pure rules: track geometry, speed/steering physics, checkpoints
  and laps, collisions, timing and scoring (importable by Node tests)
- `game/src/tracks.js` — the three circuits and the AI field
- `game/src/input.js` — held-key tracking for arrows / WASD
- `game/src/render.js` — canvas painting: track, start line, cars
- `game/src/main.js` — championship flow, AI and player driving, the race loop, and the
  `?shot=start|race|serpent|end` screenshot scenes (each plays the real rules forward
  with an autopilot, the kit starter's staging pattern)
- `screenshots/` — renders of the game itself, taken in a browser from those scenes

## Run it

Serve `game/` with any static file server and open `index.html` in desktop Chrome, or
run the hand-in locally:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Licensed under the MIT License (see `LICENSE`).
