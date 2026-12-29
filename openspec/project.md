# OpenSpec Project Context: Apex Nitro

## 1. Overview
**Apex Nitro** (`supercar-game` in `package.json`) is a browser-based 3D arcade street racer built with **Angular 22** and **Three.js**. All 3D models, tracks, textures, VFX, and Web Audio sound effects are procedurally generated in TypeScript—there are no external asset downloads.

- **Workspace root:** `/Users/niteshawasthi/Downloads/apex-nitro`
- **Dev server:** `http://localhost:4200` (`npm start`)
- **Save key:** `localStorage` under `apex-nitro-save-v1`

---

## 2. Tech Stack & Tooling
- **Framework:** Angular `^22.3.0` (`@angular/build:application`, standalone components, `OnPush` change detection, Angular signals: `signal`, `computed`, `input`, `output`, `viewChild`, `afterNextRender`)
- **3D & Post-processing:** `three` `^0.188.0` (`WebGLRenderer`, `ACESFilmicToneMapping`, `PCFShadowMap`, `OrbitControls`, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`)
- **Typography:** `@fontsource/orbitron` (500, 700, 900) and `@fontsource/rajdhani` (500, 700)
- **Language:** TypeScript `~6.0.2` (strict config across `tsconfig.app.json`, `tsconfig.spec.json`, `tsconfig.e2e.json`)
- **Unit Testing:** Vitest `^5.0.0` via `ng test --watch=false` (`jsdom` `^31.0.0`)
- **E2E Testing:** Playwright `^1.66.1` (`playwright.config.ts`, desktop `1280x720` + mobile `Pixel 7`, `msedge` default or `E2E_CHANNEL=chrome`, port `4300`)
- **Formatting:** Prettier `^3.8.1` (`.prettierrc`)
- **Runtime Requirement:** Node.js `22.22.3+`, `24.15+`, or `26+`

### Verification Commands
```bash
npm run typecheck  # tsc --noEmit on app, spec, and e2e tsconfigs
npm test           # Vitest unit tests (simulation + app)
npm run build      # Production build to dist/ (initial budget: 1MB warn / 2MB error)
npm run e2e        # Playwright E2E tests (e2e/menu.spec.ts, e2e/race.spec.ts, e2e/mobile.spec.ts)
npm run verify     # Runs typecheck, test, build, and e2e sequentially
```

---

## 3. Architecture & Directory Layout

The codebase enforces a strict separation between **Angular UI**, **pure 60 Hz simulation**, **Three.js presentation**, and **reusable procedural 3D car module**:

```
src/app/
  app.ts / app.html        # Root shell, screen state machine, career progression, __apex debug hook
  core/
    data.ts                # Pure static data: CARS, TRACKS, EVENTS, RIVAL_NAMES, stats & performance math
    save.ts                # localStorage persistence (SaveData, Settings, buyUpgrade, paintFor, upgradesFor)
    input.ts               # InputState: merges keyboard + touch with edge-latched presses (consume)
    audio.ts               # GameAudio: procedural Web Audio synthesizer (engine, screech, wind, SFX)
  game/
    engine.ts              # GameEngine: owns WebGLRenderer, EffectComposer, 60Hz fixed-timestep loop,
                           #   showroom/race scenes, and emits throttled HudSnapshot (~12 Hz) to UI
    sim/
      track.ts             # Track: closed polar-harmonic loop resampled by arc length (s, d coordinates),
                           #   curvature, banking, slope, shortcut corridor, ramps, boost pads, nitro bottles
      race.ts              # Race: deterministic-ish 60Hz physics, nitro/shockwave, drifting, stunts,
                           #   knockdowns, AI driver / TouchDrive autopilot, SimEvent emission
      race.spec.ts         # Simulation unit tests (track geometry, countdown, full AI laps, nitro, stunts, KDs)
    render/
      race-view.ts         # RaceView: interpolates Race state, updates CarRig visuals, chase camera, VFX
      world.ts             # World: procedural track ribbons, barriers, biomes (metro/coast), props
      cars.ts              # buildCar(): Vertex RS (from car3d) + light lofted bodies (hatch/coupe/wedge)
      vfx.ts               # Pooled particles, shockwave rings, speed lines
  ui/
    garage.component.ts    # Car selection, paint swatches, stat bars, credit-based upgrades
    hud.component.ts       # Race HUD: position, lap, progress, leaderboard, popups, speedometer, nitro bar
    settings.component.ts  # Audio volumes, Manual vs TouchDrive, auto-accelerate, quality, camera shake
    touch-controls.component.ts # On-screen touch steering, drift, and nitro buttons
  car3d/                   # Standalone/reusable procedural Vertex RS supercar + CarRig + showroom studio
    car-rig.ts             # CarRig: animates wheels, steering, suspension, brake/headlights
    car-catalog.ts         # CAR_CATALOG for standalone Car3DComponent showroom
    studio.ts              # Environment map (createEnvironment), studio lights, stage
    dispose.ts             # disposeObject() for GPU memory cleanup
    model/                 # Procedural geometry & materials (supercar.factory.ts, body.ts, wheels.ts, etc.)
    game/                  # VehicleController / VehicleState contracts
```

### Key Architectural Boundaries
1. **Simulation Purity (`game/sim/`):** `Track` and `Race` have zero dependencies on Three.js, DOM, Angular, or Web Audio. `Race` emits `SimEvent`s; `GameEngine` and `RaceView` react to them.
2. **Throttled UI Bridge (`game/engine.ts`):** `GameEngine` runs `requestAnimationFrame` with a fixed `DT = 1/60` accumulator and sends `HudSnapshot` to Angular at ~12 Hz, avoiding per-frame Angular change detection.
3. **Lazy Chunking (`app.ts`):** `GameEngine` (and Three.js) is dynamically imported (`await import('./game/engine')`) inside `afterNextRender` so the menu shell paints first.
4. **CarRig Naming Contract:** All cars (both the detailed `Vertex RS` and the lighter `hatch`/`coupe`/`wedge` bodies) adhere to the `CarRig` node/material contract (`wheel_FL`, `wheel_FR`, `wheel_RL`, `wheel_RR`, `CarPaint`, `HeadlightLED`, `TailLightLED`).
5. **E2E Test Hook:** `window.__apex()` exposes `GameEngine['debug']()` as a read-only inspection hook for Playwright tests.

---

## 4. Core Domain Model & Gameplay Mechanics

### Cars & Upgrades (`src/app/core/data.ts`, `save.ts`)
- **4 Cars (`CARS`):**
  - `kestrel` — **Kestrel GT** (Class `D`, body `hatch`)
  - `marlin` — **Marlin RT** (Class `C`, body `coupe`)
  - `solace` — **Solace X** (Class `B`, body `wedge`)
  - `vertex-rs` — **Vertex RS** (Class `S`, body `vertex`)
- **Stats (`Stats`):** `speed`, `accel`, `handling`, `nitro` (0–100).
- **Upgrades:** Up to `MAX_UPGRADE = 5` levels per stat (`UPGRADE_COSTS = [800, 1400, 2200, 3200, 4500]`), each level adding `+4` (`UPGRADE_STEP = 4`, capped at 100).
- **Physics Mapping (`performanceFor`):** Converts `Stats` into `topSpeed` (m/s), `accel` (m/s²), `turn` (rad/s), `nitroBonus`, and `nitroDrain`.

### Tracks & Biomes (`src/app/core/data.ts`, `game/sim/track.ts`)
- **2 Tracks (`TRACKS`):**
  - `metro` — **Neon Metropolis** (`biome: 'metro'`, radius `520`)
  - `coast` — **Coastal Highway** (`biome: 'coast'`, radius `600`)
- **Coordinate System:** Track space `(s, d, y)` where `s` is arc-length distance along the closed loop, `d` is lateral offset (`HALF_WIDTH = 9`, positive = driver's right), and `y` is height above road surface. `Track.pointAt()` converts `(s, d, y)` to world `(x, y, z)`.
- **Track Features:**
  - **Shortcut:** Placed automatically on the inside of the tightest bend (`offset: 21`, `half: 4.5`) so it is genuinely shorter.
  - **Props:** `Ramp` (`flat` or `barrel`), `Pad` (boost pads), `Bottle` (`blue` or `yellow` nitro pickups), and `checkpoints` at 1/3 and 2/3 track length.

### Race Rules & Controls (`game/sim/race.ts`, `core/input.ts`)
- **Countdown:** `3.999` seconds; racers are held on the grid until countdown reaches `1` (`go`).
- **Nitro & Shockwave:**
  - Single tap activates standard `boost`.
  - Double tap (within `DOUBLE_TAP = 0.4`s) or single tap at full bar (`nitro >= 1`) triggers `shockwave` (`+17` m/s `SHOCKWAVE_BONUS`, ramming rivals causes `knockdown`).
- **Drifting & Stunts:**
  - Steering + braking triggers `drifting`, which charges nitro.
  - Launching off ramps makes the car `airborne`; pressing brake/drift in mid-air triggers a flat `spin` stunt; barrel ramps induce `roll`.
- **Control Modes:**
  - `manual`: Keyboard (`WASD` / Arrows, `Space` nitro, `Esc`/`P` pause) or Touch (`TouchControlsComponent`), with optional `autoAccelerate`.
  - `touchdrive`: Uses `Race.drive()` autopilot to steer between lanes; steering toward the shortcut side from the outer lane takes the cut-through.

### Career Progression (`src/app/app.ts`, `core/data.ts`)
- **6 Career Events (`EVENTS`):** `e1` Ignition → `e2` Salt Air → `e3` Night Shift → `e4` Cliffhanger → `e5` Voltage → `e6` Apex Final.
- **Unlock Rule:** Event `i` is unlocked when `i === 0` or `save.medals[EVENTS[i - 1].id] <= 3` (podium finish).
- **Screens (`Screen`):** `'loading' | 'menu' | 'garage' | 'tracks' | 'settings' | 'race' | 'results' | 'error'`.

---

## 5. Conventions & Constraints for Future Changes
- **OpenSpec-First Development Workflow:** Before implementing any new feature, enhancement, or non-trivial change, first propose the OpenSpec files (`openspec/changes/<change-id>/proposal.md`, `tasks.md`, and delta `specs/<capability>/spec.md`) and align on the specification before modifying application code.
- **Keep `game/sim/` pure and deterministic:** Always accept an injectable `random?: () => number` in `RaceConfig` and never import Three.js or DOM APIs into `game/sim/`.
- **Preserve `InputState` edge-latching:** Use `input.consume(action)` for edge-triggered actions (`nitroPress`, `brakePress`) so taps between 60 Hz sim steps are never dropped.
- **Respect GPU resource lifecycle:** Call `disposeObject()` when removing procedural Three.js meshes/rigs (e.g., when switching cars in showroom or leaving a race).
- **Quality & Mobile Scaling:** Maintain `high` vs `low` quality toggles (`EffectComposer` + `UnrealBloomPass` + shadow map enabled only on `high`; lower pixel ratio on `low`).
- **Verify end-to-end:** Any change to simulation, UI, or rendering should pass `npm run typecheck`, `npm test`, `npm run build`, and relevant Playwright specs in `e2e/`.
