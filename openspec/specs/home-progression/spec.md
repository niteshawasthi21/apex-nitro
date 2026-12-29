# Capability Spec: Home Screen, Car Selection & Level Progression

## 1. Home Screen
- **Entry Actions:** On launch (`menu` screen), display:
  - **Play Game** (`data-testid="play"`): Launches `currentLevelId` (next playable unlocked level).
  - **Select Car** (`data-testid="open-car-select"`): Opens `CarSelectComponent`.
  - **Select Map** (`data-testid="open-maps"`): Opens `MapSelectComponent`.
  - **Player Progress** (`data-testid="open-progress"`): Opens `ProgressComponent`.
  - **Garage** (`data-testid="open-garage"`): Opens `GarageComponent`.
  - **Settings** (`data-testid="open-settings"`): Opens `SettingsComponent`.
- **Profile Summary:** Displays `Credits`, `Car`, `Progress` (`completed/25`), `Wins`, and `Best time`.

## 2. Car Selection & Garage
- **Cars & Unlock Costs:**
  - `kestrel` (Kestrel GT, Class D): Unlocked by default (`0` credits).
  - `marlin` (Marlin RT, Class C): `1500` credits.
  - `solace` (Solace X, Class B): `3500` credits.
  - `vertex-rs` (Vertex RS, Class S): `6000` credits.
- **Specs:** Every car displays `Top Speed`, `Acceleration`, `Handling`, `Braking`, and `Nitro`.
- **Separate Purchase & Selection:** Purchasing a locked car (`buyCar`) deducts credits and permanently adds the car to `unlockedCars` without changing `carId`. Selecting (`selectUnlockedCar`) requires the car to be in `unlockedCars`.
- **Garage:** Unlocked cars can be customized with paint swatches/color picker and 5-level stat upgrades.

## 3. Map Selection & 5-Level Progression
- **Environments (5 Maps × 5 Levels = 25 Levels):**
  1. `city` — **City Racing** (unlocked by default)
  2. `desert` — **Desert Highway**
  3. `mountain` — **Mountain Roads**
  4. `snow` — **Snow Tracks**
  5. `jungle` — **Jungle Adventure**
- **Progression Rules:**
  - Levels unlock sequentially within each map (`1 → 2 → 3 → 4 → 5`).
  - A podium finish (`position <= 3`) marks a level completed.
  - Completing Level 5 of Map $i$ unlocks Map $i + 1$ and triggers an unlock celebration banner/animation.
  - Completing `jungle-5` triggers the final campaign-completion state.
  - Completed levels remain replayable; locked maps and levels are disabled and guarded in `App.start()`.

## 4. Save & Edge Cases
- **Persistence (`localStorage` key `apex-nitro-save-v1`):** Persists `credits`, `carId`, `unlockedCars`, `unlockedMaps`, `completedLevels`, `currentLevelId`, `paints`, `upgrades`, `bestTimes`, `medals`, `wins`, `knockdowns`, and `settings`.
- **Migration & Resilience:** `loadSave()` migrates legacy `e1`–`e6` saves and falls back safely on corrupt JSON; `writeSave()` returns `false` on storage failure so the UI surfaces a non-blocking session-only warning.
- **Mid-Race Exit:** Quitting or pausing mid-race does not call `applyRaceCompletion()` and never marks a level completed.
