# Sweaty Game

Sweaty Game is an original Three.js kart racer with four themed closed-loop tracks: The Arena, The Mountain, The City, and The Farm. Each map has its own sky, fog, lighting, ground palette, and trackside assets. Terrain and asphalt use tiled procedural color and bump textures; the City has emissive storefronts, while the Farm features barns, silos, crop fields, and livestock.

The racing scene includes continuous curbs, neon guardrails, chevrons, detailed scenery, chibi superhero drivers, sculpted character karts, item effects, collision feedback, speed-based FOV, wind streaks, and drift-release boost flames. Driving uses screen-space-correct steering and a 151 km/h top speed.

## Run

Use Node.js 22 or newer. From the project root, run `node serve.ts` and open <http://localhost:8080>. Three.js is imported from the local `game/vendor/three/` folder. No CDN or network access is used.

## Controls

- **W / Up** accelerate.
- **S / Down** brake, then reverse.
- **A / Left** steer toward screen-left.
- **D / Right** steer toward screen-right.

## Steering checks

Open `?test=right` or `?test=left` to run a two-second steering test and freeze with heading and screen-right displacement values. Open `?selftest=1` to assert that D produces positive screen-right velocity projection and A produces negative screen-right velocity projection.

## Foundation

The source modules separate vehicle physics, spline track geometry, barrier construction, environment assets, kart construction, chase camera, items, HUD, and the main loop. Each track uses a closed Catmull–Rom spline with a 14 m asphalt ribbon, markings, curbs, and guardrails. Add `?shot=1` through `?shot=4` to stage frozen race frames; combine with `?map=1` through `?map=4` to stage any map.

## Meter scale

| Asset | Dimensions |
| --- | --- |
| Kart | 2.2 m long × 1.4 m wide |
| Rear / front wheel diameter | 0.55 m / 0.45 m |
| Driver head diameter | 0.28 m, under a 0.36 m helmet |
| Road | 14 m wide |
| Curb | 0.50 m wide × 0.12 m high |
| Guardrail | 0.75 m high |
| Tire stack | 0.70 m diameter |
| Gantry | 6 m high, pillars outside the 14 m road |
| Trees / tents / lamps | 6–10 m / 4 m / 6 m |
| Spectator | 1.7 m high |
| Chase camera | 7 m behind, 2.6 m high |

## Mountain map inspiration

The Mountain’s canyon dust-bowl palette and landmark composition take broad visual inspiration from the CC BY reference by **amogusstrikesback2**. The scenery geometry and implementation are original; no reference meshes or assets were copied.

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/meongs123/sweaty-game/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/meongs123/sweaty-game/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
