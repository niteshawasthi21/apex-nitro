# Implementation Tasks: Noida City Rooftop Map (`add-noida-city-map`)

## Phase 1: Track & Physics Foundation + Noida Level 1 Prototype (`data.ts`, `save.ts`, `track.ts`, `race.ts`)
- [ ] Extend `Biome` in `src/app/core/data.ts` to include `'noida'` and add `noida-1` (validation milestone) + `noida-2`..`noida-5` `TrackDef` rooftop configurations.
- [ ] Update `src/app/core/save.ts` so `'noida'` is unlocked by default in `defaultSave()` and `migrateSave()`, independent of `city → jungle` progression.
- [ ] Add `TerraceSegment` and `Gap` (with validated `respawnS`, `fromElevation`, `toElevation`) + `gapAt(s)` and `surfaceElevation(s)` in `src/app/game/sim/track.ts`, ensuring shared geometry for simulation and rendering and jump feasibility for the slowest car (`Kestrel GT`) without Nitro.
- [ ] Update `Racer` and `Race` in `src/app/game/sim/race.ts`:
  - Add `penaltyTime`, `rawFinishTime`, and `activeJump: { gap: Gap; absY: number; prevAbsY: number; handled: boolean } | null`.
  - Implement slope+speed ramp launch, limited airborne steering, and previous/current frame surface-crossing landing detection.
  - Implement `failJump(r)` respawning at validated `gap.respawnS` with `+3.0s` `penaltyTime`, `grace = 1.8s`, duplicate-respawn guard, and checkpoint integrity.
  - Keep live positions by `dist` and final classification by adjusted `finishTime = rawFinishTime + penaltyTime`.
  - Update `Race.drive()` so AI aligns to ramps without forced Nitro consumption and recovers cleanly.
- [ ] **Milestone Check:** Write and run deterministic unit tests in `race.spec.ts` validating `noida-1` ramps, surface-crossing landings, undershoot/overshoot/elevation failures, safe respawning, AI full-lap completion, and final penalty classification.

## Phase 2: Noida 3D World, Camera & Engine Integration (`world.ts`, `race-view.ts`, `engine.ts`)
- [ ] Add `'noida'` winter morning theme (`Fog(0xcad4de, 80, 480)`, muted overcast lighting) to `src/app/game/render/world.ts`.
- [ ] Render segmented terrace decks directly from `track.terraces` with capped concrete building facades down to `y = 0` and open sky in `track.gaps`.
- [ ] Implement `buildNoida()` using `InstancedMesh` for distant residential towers, ground-level blue industrial roofs, water tower, and rooftop props.
- [ ] Update `RaceView.updateCamera()` in `src/app/game/render/race-view.ts` for smooth ramp/airborne landing visibility (desktop & portrait mobile) and `snap = true` on `'penalty'` respawn.
- [ ] Update `RaceResult` and HUD in `src/app/game/engine.ts` to expose `rawTime`, `penaltyTime`, and adjusted `time` (`finishTime`).

## Phase 3: UI Integration (`map-select.component.ts`, `progress.component.ts`, `app.html`, `styles.scss`)
- [ ] Add Noida City card & biome thumbnail styling in `MapSelectComponent` and `styles.scss` (unlocked from start).
- [ ] Display raw time, penalties (when > 0), and adjusted time on the Results screen in `app.html` and in `ProgressComponent`.

## Phase 4: Full Verification (`race.spec.ts`, `save.spec.ts`, `menu.spec.ts`)
- [ ] Verify all 5 Noida levels (`noida-1`..`noida-5`) for jump feasibility, surface-crossing landings, and AI completion in `race.spec.ts`.
- [ ] Verify existing maps (`city`..`jungle`) remain unaffected.
- [ ] Run `npm run typecheck`, `npm test`, `npm run build`, and `E2E_CHANNEL=chrome npm run e2e` (desktop + mobile).
