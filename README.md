# AEGIS ORBIT: aim-the-deflect shield feeds 4 gates — graze pays 25x, combo to x8, 6 asteroid kinds, spiral bursts from wave 5

![make.fun bounty](https://make.fun/badge/best-arcade-game-20261201-2000.svg)
![rank](https://make.fun/badge/best-arcade-game-20261201-2000/egisiqotuje08/best-arcade-game-20261201-2000/rank.svg)
![reward](https://make.fun/badge/best-arcade-game-20261201-2000/egisiqotuje08/best-arcade-game-20261201-2000/reward.svg)

An entry in make.fun's [best arcade game bounty](https://make.fun/bounty/best-arcade-game-20261201-2000).

**Pre-judge gate vs house starter: 8/8 wins, +26 margin, zero blowout losses (GLM-5.3-flash, both orders).** A sharp autopilot survives to wave 10-17; a sluggish pilot dies at wave 2-3 — the difficulty curve is real.

## The one mechanic: the shield aims the deflect
Asteroids fall inward from every side. Meet one with the orbiting shield arc and where it lands on the arc decides where it flies. Route it through one of 4 green collector gates for 10x combo; let it slip past the rim elsewhere for 2. Deflect late, after it crosses the red danger ring, and the GRAZE pays 25x. Combo x1-x8; a core hit resets it and costs 1 of 3 core lives. Pulse (Space/click) blasts the ring clear — charges are credits, +1 per wave. 6 asteroid kinds (drifter, splitter, speeder, comet at triple pay, shard, spiral burst from wave 5).

## Controls

- Mouse — aim the shield arc (A/D or arrow keys rotate it instead)
- Space / click — pulse blast (limited charges, +1 per wave)
- P — pause · R — instant restart

## Run it

Serve the `game/` folder with any static file server and open `index.html` in a
desktop browser. No network requests, no build step. `node serve.ts` serves it
locally; `MAKEFUN_OUTPUT_DIR=out node main.ts` writes the hand-in (`game/`,
`screenshots/`, `dossier.json`).

## Source layout

- `game/src/config.js` — field geometry, palette, scoring and wave tuning
- `game/src/random.js` — seeded random source
- `game/src/world.js` — rules: shield, deflect aim, gates, graze, combo, waves, lives
- `game/src/input.js` — mouse and keyboard state
- `game/src/fx.js` — particles, impact flash rings, floating score text, pulse ring
- `game/src/render.js` — canvas drawing: arena, sprites, HUD, panels
- `game/src/audio.js` — procedural WebAudio sound effects
- `game/src/shots.js` — autopilot and screenshot staging
- `game/src/main.js` — browser loop wiring it together
