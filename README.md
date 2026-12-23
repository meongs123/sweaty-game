# Sweaty Game

Sweaty Game is a Three.js kart-driving foundation. Stage 1 focuses on a closed spline road with continuous curbs, guardrails, tire stacks, chevron signs, and an original trackside environment with trees, tents, grandstand, lamps, clouds, hills, and container stacks. It also has a single layered kart, chase camera, collision response, screen-space-correct steering, 151 km/h top speed, speed-based FOV, wind streaks, and drift-release boost flames.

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

The source modules separate vehicle physics, spline track geometry, barrier construction, kart construction, chase camera, and the main loop. The track uses a closed Catmull–Rom spline with a dark ribbon road, curbs, grass, and a sunset sky.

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
