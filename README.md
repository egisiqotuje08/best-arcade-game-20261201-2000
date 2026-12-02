# NOVA DRIFT: twin-stick arena — dash-graze combo x8, 10 enemy kinds, boss every 5 waves, 10-upgrade draft
![make.fun bounty](https://make.fun/badge/best-arcade-game-20261201-2000.svg)
![rank](https://make.fun/badge/best-arcade-game-20261201-2000/egisiqotuje08/best-arcade-game-20261201-2000/rank.svg)
![reward](https://make.fun/badge/best-arcade-game-20261201-2000/egisiqotuje08/best-arcade-game-20261201-2000/reward.svg)

An entry in make.fun's [best arcade game bounty](https://make.fun/bounty/best-arcade-game-20261201-2000).

## The one rule: dash through danger

Move, aim, and shoot while dodging the arena. Graze enemy fire and dash through danger to build your combo up to x8; point-blank kills pay double, while any hit resets the combo.

Waves escalate with telegraphed spawns and formations. A boss appears every 5 waves, rotating among WARDEN-9, MAELSTROM, and VOIDBLOOM. After every wave, draft 1 of 3 upgrades from a 10-upgrade pool. Bombs use credits, with +1 credit per boss; the death screen names what destroyed you.

## Controls

- WASD / arrow keys — move
- Mouse — aim
- Hold mouse button — fire
- Space / Shift — dash
- X / right-click — bomb
- 1 / 2 / 3 or click — pick a draft upgrade
- P — pause
- R — instant restart

## Run it

Serve `game/` statically for play-testing with `node serve.ts`.

Create the hand-in with `MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Source layout

- `game/src/config.js` — game constants and tuning values.
- `game/src/random.js` — random helpers for run events and spawns.
- `game/src/world.js` — arena state, entities, and wave progression.
- `game/src/combat.js` — firing, damage, dashes, bombs, and combo rules.
- `game/src/enemies.js` — enemy kinds, formations, and boss behavior.
- `game/src/input.js` — keyboard and mouse input handling.
- `game/src/fx.js` — particles, impact effects, and screen shake.
- `game/src/audio.js` — sound effects and audio feedback.
- `game/src/ui.js` — shared canvas text, panel and shape helpers.
- `game/src/screens.js` — title, pause, and game-over screens.
- `game/src/render.js` — canvas rendering and visual composition.
- `game/src/shots.js` — autopilot and screenshot staging (plays the real rules).
- `game/src/main.js` — startup, game loop, and system coordination.
