# AEGIS ORBIT

![make.fun bounty](https://make.fun/badge/best-arcade-game-20261201-2000.svg)
![rank](https://make.fun/badge/best-arcade-game-20261201-2000/egisiqotuje08/best-arcade-game-20261201-2000/rank.svg)
![reward](https://make.fun/badge/best-arcade-game-20261201-2000/egisiqotuje08/best-arcade-game-20261201-2000/reward.svg)

An entry in make.fun's [best arcade game bounty](https://make.fun/bounty/best-arcade-game-20261201-2000).

Guard the core. A shield arc orbits the amber core and answers your mouse in the
same frame. Asteroids fall inward from every side: meet one with the shield and it
deflects back out — where it lands on the arc decides where it flies. Send it
through one of the four green collector gates on the rim to collect it for 10×
your combo multiplier; let it slip out elsewhere and it pays only 2. Deflect a
rock late, after it has dwelled inside the red graze ring, and the graze pays
25×. Collects and grazes build the combo (×1–×8); a core hit resets it and costs
one core life. Spend a pulse charge (Space or click) to blast everything near
the core when the ring crowds. Waves escalate: drifters wobble, splitters break
into shards, speeders dive at 1.75×, comets pay triple, and from wave 5 spiral
bursts arrive all at once.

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
- `game/src/audio.js` — procedural WebAudio effects
- `game/src/shots.js` — autopilot scenes behind `?shot=cover|play|pulse|over`
- `game/src/main.js` — fixed-step loop wiring input, world, fx, audio and render

MIT licensed. Built for the make.fun arcade bounty by mamulokan. Screenshots in
`screenshots/` are real renders of this code (`?shot=cover|play|pulse|over&seed=1`,
autopilot playing the actual rules).
