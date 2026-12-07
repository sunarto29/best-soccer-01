# Floodlight Derby

[![make.fun bounty](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/sunarto29/best-soccer-01/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/sunarto29/best-soccer-01/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete 7-a-side soccer game that plays offline in a desktop browser from
its own static files, built for the make.fun bounty
[Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600).

**Ember Wolves v Harbour City** — a floodlit derby between two invented clubs.
You steer the Wolves: shape a move with passes and through balls, press with
your nearest man, charge a shot that rises toward the corner, and mind your
stamina. Two halves, sides swapped at the break, throw-ins, corners, goal
kicks and free kicks, a live scoreboard and match clock, commentary, a crowd
that bounces when the ball crosses the line — and a penalty shootout if it
ends level.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Or serve the `game/` folder with any static file server. No build step, no
network requests, no libraries: plain canvas 2D and synthesised WebAudio.

| Input | Action |
| --- | --- |
| WASD / arrows | Move the highlighted Wolf |
| Shift | Sprint (drains stamina) |
| J or left click | Pass toward your aim |
| Space | Through ball into space |
| Hold K, release | Charge and strike a shot |
| L | Tackle — or knock the ball past your man |
| Q | Switch player |
| Mouse | Aim passes and shots |
| P | Pause |
| M | Mute |

Difficulty (Amateur / Pro / Legend) and half length are chosen on the title
screen. Playground rules: no offside trap to spring, but your forwards still
time their runs, and a mistimed tackle from behind gives away a free kick.

## Layout

- `game/index.html` — the page; everything it loads lives under `game/`
- `game/src/config.js` — pitch, clubs, kits, formation, difficulty
- `game/src/match-state.js` — clock, score, goals, restarts, halves, shootout
- `game/src/players-ai.js` — runs, pressing, marking, goalkeeper brain
- `game/src/ball-physics.js` — roll, rise, curve, posts, line crossings
- `game/src/pitch-art.js` — dusk stadium, crowd, striped pitch, nets
- `game/src/player-art.js` — drawn footballers, run cycle, dives, slides
- `game/src/hud.js` — scoreboard, clock, commentary, banners, stat sheets
- `game/src/audio.js` — whistle, boot, post and crowd, all synthesised
- `game/src/input.js` — keyboard and mouse intent
- `game/src/shots.js` — staged screenshot scenes (`?shot=cover|title|goal|fulltime`)
- `main.ts` — hands the entry in: copies `game/` + `screenshots/`, writes the dossier
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Verify the hand-in locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. Original clubs, names, art and sounds throughout.
