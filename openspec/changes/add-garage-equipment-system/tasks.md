# Implementation Tasks: Garage Equipment & Visual Customization System

## Phase 1: Equipment Data, Save Migration & Physics Integration (`data.ts`, `save.ts`, `race.ts`)
- [ ] Define `EquipmentCategory`, `EquipmentTier`, `EquipmentItem`, `EQUIPMENT_CATALOG` (8 categories × 3 tiers = 24 items), and `CarCosmetics` in `src/app/core/data.ts`.
- [ ] Update `effectiveStats()` and `performanceFor()` in `data.ts` to compute stats + `landingStability` + `impactShield` from equipped items.
- [ ] Update `SaveData` in `src/app/core/save.ts` with `ownedEquipment`, `equippedEquipment`, `cosmetics`, and `ownedCosmetics`.
- [ ] Implement `buyEquipment()`, `equipEquipment()`, `unequipEquipment()`, `buyCosmetic()`, `setCosmetic()`, and legacy `save.upgrades` migration in `save.ts`.
- [ ] Integrate `impactShield` (wall/bump speed retention) and `landingStability` (rough-landing recovery) in `src/app/game/sim/race.ts`, keeping Noida rooftop jump trajectories balanced.

## Phase 2: 3D Visual Customization (`cars.ts`, `car-rig.ts`, `engine.ts`, `race-view.ts`)
- [ ] Extend `CarRig` and `buildCar()` in `src/app/car3d/car-rig.ts` and `src/app/game/render/cars.ts` to support `rims`, `spoiler`, `bodyKit`, `decal`, and `underglow` per `BodyStyle`.
- [ ] Update `GameEngine.showroom()` and `RaceView` in `src/app/game/engine.ts` and `src/app/game/render/race-view.ts` to pass `cosmetics` for the player (and stock defaults for rivals).

## Phase 3: Garage UI/UX Redesign (`garage.component.ts`, `app.ts`, `app.html`, `styles.scss`)
- [ ] Redesign `GarageComponent` with Performance (8 equipment categories, 3-tier cards, before/after stat delta bars, Buy/Equip/Unequip/Locked states) and Visuals (Paint, Rims, Spoiler, Body Kit, Decals, Underglow) tabs.
- [ ] Ensure responsive desktop and mobile layouts in `src/styles.scss` while preserving `car-<id>`, `credits`, `paint`, and `back` test IDs.

## Phase 4: Testing & Verification (`save.spec.ts`, `race.spec.ts`, `menu.spec.ts`, `mobile.spec.ts`)
- [ ] Add unit tests in `save.spec.ts` for equipment purchase, credit deduction, duplicate/insufficient-credit guards, compatibility, equip/unequip, per-car persistence, and legacy `upgrades` migration.
- [ ] Add unit tests in `race.spec.ts` verifying equipment performance effects and Noida jump balance.
- [ ] Update `e2e/menu.spec.ts` and `e2e/mobile.spec.ts` to cover Garage equipment purchase/equip, visual customization, and mobile layout.
- [ ] Run `npm run typecheck`, `npm test`, `npm run build`, and `E2E_CHANNEL=chrome npm run e2e`.
