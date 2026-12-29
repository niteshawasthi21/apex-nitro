# Apex Nitro

A browser arcade street racer built with Angular 22 and Three.js. Cars, tracks, textures and sounds are generated in code, so there are no asset downloads.

## Run it

Needs Node.js 22.22.3+, 24.15+ or 26+.

```bash
npm install
npm start          # http://localhost:4200
```

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | `A` `D` / `←` `→` | left / right buttons |
| Brake, drift (with steering), flat spin (in the air) | `S` / `↓` | DRIFT |
| Throttle (when auto-accelerate is off) | `W` / `↑` | — (leave auto-accelerate on) |
| Nitro; double tap or tap on a full bar for Shockwave | `Space` | NITRO |
| Pause | `Esc` / `P` | ❚❚ |

**TouchDrive** (Settings) steers for you: left and right change lane, and pressing toward the shortcut side from the outer lane takes it.

## Verify

```bash
npm run typecheck  # strict TypeScript: app, unit tests, e2e
npm test           # simulation unit tests, including full AI laps
npm run build      # production build in dist/
npm run e2e        # browser tests (uses installed Edge; E2E_CHANNEL=chrome to switch)
npm run verify     # all of the above
```

## Layout

```
src/app/
  core/          game data, saves (localStorage), input, synthesised audio
  game/sim/      track and race rules at a fixed 60 Hz; no rendering or DOM
  game/render/   world, cars, chase camera, pooled effects
  game/engine.ts renderer and loop; sends the UI a snapshot about 12 times a second
  ui/, app.*     menus, garage, HUD, touch controls
  car3d/         the detailed Vertex RS model and car rig (see car3d/README.md)
```

`game/engine.ts` and Three.js are loaded as a separate chunk after the menu shell.

## Tuning

- Cars, upgrades, tracks and career events: `src/app/core/data.ts`
- Handling, nitro, stunts and AI: `src/app/game/sim/race.ts`
- Ramps, boost pads, bottles and the shortcut: `src/app/game/sim/track.ts`
