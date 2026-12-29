# Delta Spec: Noida City Rooftop Map

## 1. Map & Progression Independence
- **Map Definition:** `noida` (**Noida City**, subtitle `Skyline Rooftops`, `biome: 'noida'`) with **5 unique level track configurations** (`noida-1`..`noida-5`) increasing in gap count, elevation delta, and landing precision.
- **Unlock Rule:** `noida` MUST be present in `SaveData.unlockedMaps` by default and after `migrateSave()`, independent of `city → jungle` progression.

## 2. Shared Geometry & Jump Feasibility (`Track`)
- **Closed-Loop Preservation:** `noida` uses the closed-loop `Track` architecture with shared `TerraceSegment[]` and `Gap[]` definitions used identically by `Race` and `World`. Existing tracks have empty `terraces` and `gaps` arrays.
- **Start/Finish & Checkpoints:** `s = 0` and all `checkpoints` MUST lie on `TerraceSegment`s (never inside a `Gap`).
- **Jump Feasibility:** Every mandatory `Gap` MUST be clearable by the slowest car (`Kestrel GT`) at normal approach speed (`>= 55 m/s`) without Nitro.

## 3. Surface-Crossing Landing, Safe Respawn & Penalty Standings (`Race`)
- **Surface-Crossing Landing:** `Racer.activeJump` tracks `prevAbsY` and `absY`. Landing succeeds only when descending (`vy <= 0`), horizontally within a `TerraceSegment` (`surfaceElevation(s) !== null`) and laterally within `[-HALF_WIDTH - 0.5, HALF_WIDTH + 0.5]`, and crossing `prevAbsY >= destElev - 0.35` to `absY <= destElev + 0.1`.
- **Failure Detection:** Undershooting, overshooting, or arriving below `destElev - 0.35` triggers `failJump(r)` once (`activeJump.handled = true`).
- **Safe Respawn:** `failJump(r)` places the racer at the gap's validated `respawnS` on the destination terrace (`d = 0`, `psi = 0`, `y = 0`, `vy = 0`, `speed = perf.topSpeed * 0.65`, `grace = 1.8s`), adds `+3.0s` to `r.penaltyTime`, and preserves checkpoint/lap integrity.
- **Standings:** Live race positions sort unfinished racers by track distance `dist`; finished racers sort by adjusted `finishTime = rawFinishTime + penaltyTime`. Results UI displays raw time, penalties, and adjusted time.

## 4. Camera & Visual Environment (`RaceView`, `World`)
- **Camera:** `RaceView.updateCamera()` elevates smoothly during `r.ramp || r.airborne` for landing visibility and snaps (`snap = true`) on `'penalty'` respawn.
- **Atmosphere & Geometry:** Noida winter morning fog (`near = 80m`), segmented terrace decks with capped concrete facades down to `y = 0`, open sky in gaps, and `InstancedMesh` residential towers, blue industrial roofs, and rooftop props.
