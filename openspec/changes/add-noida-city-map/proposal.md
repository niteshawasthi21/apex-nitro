# Change Proposal: Add Noida City Rooftop-to-Rooftop Map (`add-noida-city-map`)

## 1. Summary
Add **Noida City** (`id: 'noida'`, `biome: 'noida'`) as an independently unlocked environment in **Apex Nitro** featuring **rooftop-to-rooftop ("terrace-to-terrace") racing** across **5 distinct levels** (`noida-1` through `noida-5`). Racers start on an elevated building terrace, sprint across residential, industrial, commercial, and construction rooftops at varying elevations, launch across open sky-gaps via ramps, and race in a realistic Noida winter morning atmosphere.

## 2. Finalized Decisions
- **Independent Unlock:** `noida` is unlocked and playable from the start (`unlockedMaps` includes `'noida'` in `defaultSave()` and `migrateSave()`), independent of the `city → desert → mountain → snow → jungle` progression.
- **Failed Jump Recovery:** Missing a rooftop jump respawns the racer safely on the **next terrace** with a **+3.0s race-time penalty** (`penaltyTime`) and temporary collision immunity (`grace = 1.8s`).
- **Visual Direction:** Realistic Noida winter morning haze/fog, concrete building terraces with parapets, industrial blue rooftops, distant uniform residential towers, and muted overcast lighting.
- **Track Architecture:** Preserve the existing **closed-loop** `Track` architecture with reusable `TerraceSegment[]` and `Gap[]` definitions for this first implementation to minimize risk to `Track`, `Race`, `RaceView`, and existing maps.

---

## 3. Track Architecture: Closed-Loop vs. Point-to-Point

### Evaluation
- `Track` (`src/app/game/sim/track.ts`) generates a closed polar-harmonic loop resampled by arc length `s ∈ [0, length)`.
- `Race` (`src/app/game/sim/race.ts`) depends on `track.wrap(s)` for `sample()`, `vertical()`, `pickups()`, `collide()` (modulo `track.length`), `checkpoints` (`lap * L + gates[index]`), and `totalDistance = track.length * laps`.
- `RaceView` (`src/app/game/render/race-view.ts`) interpolates `(dist, d, y, psi)` via `track.pointAt()`.

### Decision: Closed-Loop with Reusable `TerraceSegment[]` & `Gap[]`
- **Choice:** Keep `Track` as a closed loop for `noida` (with `noida-1`..`noida-5` defining distinct `TrackDef` layouts/rooftop configurations).
- **Rationale:** Converting `Track` and `Race` to open-ended point-to-point splines would require rewriting `wrap()`, `collide()`, `progress()`, and `World` bounds, risking regressions across all 5 existing maps. Closed-loop with explicit `TerraceSegment[]` and `Gap[]` reuses 100% of the existing simulation and rendering pipeline while keeping `TerraceSegment` and `Gap` data structures modular for future expansion.
- **Trade-off:** The final terrace of a lap jumps back onto the Start/Finish terrace, which naturally supports 1–3 lap races.

---

## 4. Technical Design

### 4.1 Ramp Launch Physics, Jump Feasibility & Airborne Control (`race.ts`, `track.ts`)
- **Launch Velocity:** Exiting a `Ramp` (`len`, `height`) computes:
  - Horizontal momentum preserved (`r.speed` maintained).
  - Vertical velocity derived from ramp slope and approach speed: `vy = Math.min(20, Math.max(5.5, r.speed * (ramp.height / ramp.len) * 1.15))`.
  - Gravity (`GRAVITY = 24` m/s²) integrates `vy` and `absY` each `DT = 1/60` step.
- **Jump Feasibility (Slowest Car, No Nitro):**
  - Every mandatory `Gap` is validated against the slowest car (`Kestrel GT`, `topSpeed = 67.32 m/s`, conservative approach `55 m/s` without Nitro) using `t_flight = (vy + sqrt(vy^2 + 2 * GRAVITY * (fromElev - toElev))) / GRAVITY` and `reach = 55 * t_flight`. All mandatory gaps are `<= 0.75 * reach`.
- **Limited Airborne Steering:** `0.22 * r.perf.turn * r.steer * DT` allows minor mid-air alignment without overpowering ground handling.
- **Initiating Jumps:** Jumps initiate on ramp exit (`r.ramp` → `activeJump`) or driving off a terrace edge into a `Gap` (`track.gapAt(s)` when `!r.airborne`), never from `airborne = true` alone.

### 4.2 Surface-Crossing Landing Detection & Failure Detection (`track.ts`, `race.ts`)
- **Shared Geometry (`TerraceSegment[]` & `Gap[]`):**
  - Both `Race` simulation and `World` rendering read directly from `track.terraces` and `track.gaps` so rooftop elevations, ramp positions, gaps, and landing zones match 1:1 visually and physically.
- **Previous/Current Frame Surface-Crossing Landing:**
  - `Racer.activeJump` tracks `{ gap: Gap; absY: number; prevAbsY: number; handled: boolean } | null` independently of `gapAt(s)`.
  - Each step: `prevAbsY = absY`, `vy -= GRAVITY * DT`, `absY += vy * DT`.
  - **Surface-Crossing Check:** When `destElev = track.surfaceElevation(s)` is non-null (car is horizontally within a `TerraceSegment` and laterally within `[-HALF_WIDTH - 0.5, HALF_WIDTH + 0.5]`):
    - If **descending** (`vy <= 0`) AND `prevAbsY >= destElev - 0.35` AND `absY <= destElev + 0.1`: **landed cleanly** (`r.y = 0`, `activeJump = null`, normal touchdown/stunt logic).
- **Failure Detection (Undershoot, Overshoot, Wall-Clip):**
  - Undershoot: `absY < gap.toElevation - 4.0` while in `(gap.from, gap.to)` → `failJump(r)`.
  - Below-destination / wall-clip / overshoot: `s >= gap.landS` while `absY < destElev - 0.35` (without crossing down across `destElev`), or lateral `Math.abs(r.d) > HALF_WIDTH + 1.5` over a gap → `failJump(r)`.
  - `activeJump.handled = true` prevents duplicate respawns/penalties.

### 4.3 Safe Respawning, Checkpoint Integrity & Penalty Standings (`race.ts`, `engine.ts`)
- **Validated Safe Respawn (`gap.respawnS`):**
  - Each `Gap` defines a validated `respawnS` on the destination `TerraceSegment` (`>= 12m` past `gap.landS`, clear of obstacles/ramps, with `d = 0`, `psi = 0`, `y = 0`, `vy = 0`, `airborne = false`, `speed = r.perf.topSpeed * 0.65`, `grace = 1.8`).
  - `failJump(r)` adds `+3.0s` to `r.penaltyTime` and emits `'penalty'`.
- **Checkpoint Integrity:** All `checkpoints` are placed strictly on `TerraceSegment`s; no `Gap` straddles `s = 0` or a checkpoint gate. `progress(r, prevDist)` runs normally on respawn.
- **Live vs. Final Penalty-Based Standings:**
  - **Live Race Positions:** Unfinished racers sort by `b.dist - a.dist` (actual track progress).
  - **Final Classification:** Finished racers record `rawFinishTime` and `finishTime = rawFinishTime + penaltyTime`, and sort by adjusted `finishTime`.
  - **Results Screen (`app.html`, `engine.ts`):** Displays **Raw Time**, **Penalties** (`+X.XXs`), and **Adjusted Time** (`finishTime`).

### 4.4 Five Unique Levels (`data.ts`)
Each level (`noida-1`..`noida-5`) uses a distinct `TrackDef` configuration (reusing Noida `InstancedMesh` environment assets while varying track geometry, jump count, elevation steps, and ramp/landing precision):
1. **`noida-1` — Terrace Start** (1 lap, 5 rivals, 4 gentle gaps, flat/low elevation deltas ±2m, wide ramps `half: 7.0`).
2. **`noida-2` — Sector Hop** (1 lap, 5 rivals, 5 gaps mixing residential & blue-roof industrial terraces, ±4m elevation changes, `half: 6.5`).
3. **`noida-3` — Haze Sprint** (2 laps, 6 rivals, 6 gaps across commercial & residential roofs, ±6m elevation drops/climbs, `half: 6.0`).
4. **`noida-4` — Skyline Leap** (2 laps, 6 rivals, 7 gaps with construction rooftop kickers and angled approaches, ±7m elevation steps, `half: 5.5`).
5. **`noida-5` — Noida Crown** (3 laps, 7 rivals, 8 high-speed gaps combining residential, industrial, commercial, and construction terraces, ±8m elevation steps, `half: 5.2`).

### 4.5 Visual Environment (`world.ts`)
- **Noida Winter Morning Atmosphere:** `Fog(0xcad4de, 80, 480)`, `skyTop: 0xdce4ec`, `horizon: 0xbecad6`, muted `HemisphereLight(0xdbe4ee, 0x626970, 1.25)`. `near = 80m` ensures upcoming ramps, orange/amber takeoff markers, and gaps remain clearly visible.
- **Segmented Terraces & Buildings:** Road ribbons are built per `TerraceSegment` at each segment's `elevation`; concrete building facades/columns extrude down to `y = 0`; open sky-gaps have zero road/building mesh.
- **Instanced Scenery (`InstancedMesh`):** Uniform residential high-rise towers receding into fog, ground-level blue-roofed industrial sheds (`#3b78b8`), water tower, and rooftop props (parapets, water tanks, AC units, construction barriers).

### 4.6 Camera Behavior (`race-view.ts`)
- **Existing Behavior:** `RaceView.updateCamera()` uses `camPos.lerp(this.tmp, damp(14, dt))` with a `lag > 2` clamp, `height = 3.15 - this.landing * 0.7`, and `narrow = cam.aspect < 1 ? 1.22 : 1` for portrait mobile.
- **Noida Rooftop Enhancements:**
  - **Ramp Approach & Airborne:** Smoothly raise camera `height` by `+0.8m` and pitch `look` target slightly lower/further ahead when `r.ramp || r.airborne` so the destination terrace landing zone is clearly framed on both desktop and portrait mobile.
  - **Landing:** Existing `this.landing = 1` compression dip (`-0.7`) provides tactile touchdown feedback.
  - **Respawn:** On `'penalty'` (failed-jump respawn), set `this.snap = true` in `RaceView` so the camera snaps cleanly to the next terrace behind the car instead of lerping through building geometry.

### 4.7 AI & Controls (`race.ts`, `engine.ts`)
- **AI:** `Race.drive()` looks ahead `65m` for an upcoming `Gap`, steers smoothly toward the ramp centre (`0`), and maintains `throttle = true`. It does **not** automatically consume Nitro on jumps (ramps are tuned so base speed clears gaps). If an AI misses a jump, `failJump(r)` respawns it on the next terrace with `+3.0s` penalty.
- **Controls:** Keyboard (`WASD`/Arrows, `Space`), mobile touch buttons, and TouchDrive remain unchanged.

---

## 5. Assumptions, Risks & Architectural Limitations
- **Assumptions:**
  - Closed-loop `Track` with `TerraceSegment`s and `Gap`s is used; no gap straddles `s = 0` or a checkpoint gate.
  - `noida` is unlocked independently so `jungle-5` remains the 5-map core campaign finale.
- **Risks & Limitations:**
  - *Risk:* Different `elevation` values between adjacent terraces could cause `World` facade seams if `TerraceSegment` ends aren't capped. *Mitigation:* Cap both `from` and `to` ends of each building volume in `world.ts`.
  - *Risk:* High-speed overshoot on `noida-4`/`noida-5` landing past `gap.to` onto a lower roof. *Mitigation:* `activeJump` checks `absY < destElev - 1.5` at `s >= gap.landS` and handles overshoot cleanly via `failJump(r)`.
  - *Limitation:* Because `Track` is closed-loop, a 1-lap Noida race finishes on the same starting terrace where it began.
