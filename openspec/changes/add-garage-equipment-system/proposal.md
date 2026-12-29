# Change Proposal: Garage Equipment & Visual Customization System (`add-garage-equipment-system`)

## 1. Existing Garage Analysis & Gap Analysis

### Current Implementation (`garage.component.ts`, `data.ts`, `save.ts`, `engine.ts`, `cars.ts`)
- **UI (`GarageComponent`):** Displays car tabs (`CARS`), 5 stat bars (`Top Speed`, `Acceleration`, `Handling`, `Braking`, `Nitro`), a 5-pip linear upgrade button per stat (`UPGRADE_COSTS = [800, 1400, 2200, 3200, 4500]`), paint swatches + custom `<input type="color">`, and `GameEngine.showroom('garage', ...)` 3D orbit preview.
- **Data & Physics (`data.ts`, `race.ts`):** `effectiveStats(car, up)` adds `+4` per upgrade level (`MAX_UPGRADE = 5`, max `+20`, capped at `100`). `performanceFor()` converts `Stats` into `topSpeed`, `accel`, `turn`, `brakeDecel`, `nitroBonus`, `nitroDrain`.
- **Persistence (`save.ts`):** `SaveData.upgrades` stores `Record<string, Record<StatKey, number>>` and `SaveData.paints` stores `Record<string, string>`.

### Identified Gaps
1. **No Equipment System:** Upgrades are anonymous `+4` stat increments rather than purchasable, equippable/unequippable parts across `Engine`, `Turbocharger`, `Transmission`, `Nitro`, `Tires`, `Brakes`, `Suspension`, and `Chassis Protection` with `Street`, `Sport`, and `Pro` tiers.
2. **Missing Physics Depth:** Suspension landing stability and chassis collision protection are not modeled in `Race`.
3. **Limited Visual Customization:** Only body paint is customizable; there are no wheels/rims, spoilers, body kits, decals, or neon underglow on the 3D vehicle.
4. **Garage UX:** No category tabs, equipment cards, before/after stat comparison bars, or separate Purchase vs. Equip/Unequip states.

---

## 2. Recommended Equipment Architecture (Unified, No Duplicate Systems)

Rather than running two parallel upgrade systems (`upgrades` + `equipment`), **unify upgrades into the Equipment System** and migrate legacy `SaveData.upgrades` into owned/equipped equipment during `loadSave()`.

### Equipment Categories (8) & Tiers (3: `Street`, `Sport`, `Pro`)
1. **`engine` (Engine):** Boosts `speed` and `accel`.
2. **`turbo` (Turbocharger):** Boosts `accel` and `speed`.
3. **`transmission` (Transmission):** Boosts `accel` and `handling`.
4. **`nitro` (Nitro System):** Boosts `nitro` (higher `nitroBonus`, slower `nitroDrain`).
5. **`tires` (Tires):** Boosts `handling` and `braking`.
6. **`brakes` (Brakes):** Boosts `braking` and drift stability.
7. **`suspension` (Suspension):** Boosts `handling` + `landingStability` (reduces rough-landing speed loss).
8. **`chassis` (Chassis Protection):** Boosts `braking` (minor) + `impactShield` (reduces wall & car-bump speed loss).

### Equipment Item Schema (`EquipmentItem`)
- `id: string` (e.g. `'engine-street'`, `'turbo-pro'`)
- `category: EquipmentCategory`
- `tier: 'street' | 'sport' | 'pro'`
- `name: string`
- `description: string`
- `price: number` (Credits; scaled by tier: e.g. Street `600–900`, Sport `1400–2000`, Pro `2800–4000`)
- `compatibleClasses?: ('D' | 'C' | 'B' | 'S')[]` (defaults to all, with Pro items optionally gated or compatible across classes as defined)
- `stats: Partial<Stats>`
- `modifiers?: { landingStability?: number; impactShield?: number }`

Ownership (`ownedEquipment[carId]`) and installation (`equippedEquipment[carId][category]`) are tracked **independently per car**.

---

## 3. 3D Visual Customization (`cars.ts`, `car-rig.ts`)
All visual options apply to the live 3D model in both the Garage showroom and active Races (`buildCar()` + `CarRig`):
- **Paint Colors:** Existing `CarRig.setPaint(color)` on `CarPaint` material.
- **Wheel & Rim Designs:** Rim style/finish options (`stock-alloy`, `matte-black`, `gold-forge`, `neon-cyan`, `crimson-track`) updating wheel rim/spoke materials on `CarRig`.
- **Spoilers:** Swappable rear wing group (`stock`, `street-lip`, `gt-wing`, `carbon-aero`) mounted at the car's rear deck coordinates.
- **Body Kits:** Procedural aero attachments (`stock`, `street-kit`, `pro-widebody`) adding front splitter, side skirts, and rear diffuser to `chassis`.
- **Decals:** Thin `chassis`-mounted racing stripe / side accent meshes (`none`, `center-stripe`, `dual-stripe`, `side-flash`).
- **Neon Underglow:** Additive ground-plane glow sprite/mesh under `rig.root` (`none`, `cyan`, `purple`, `amber`, `red`, `emerald`), visible in both showroom and race.

---

## 4. Garage UI/UX Plan (`garage.component.ts`, `styles.scss`)
- **Left / Bottom:** Car selector strip (`car-<id>`) + prominent interactive 3D car preview (drag to orbit, scroll to zoom).
- **Top Bar:** Back button, `GARAGE` title, and live `Credits` balance (`data-testid="credits"`).
- **Right Panel (Tabbed):**
  - **Performance Tab:** 8 Equipment Category pills (`Engine`, `Turbo`, `Transmission`, `Nitro`, `Tires`, `Brakes`, `Suspension`, `Chassis`), 3 tier cards (`Street`, `Sport`, `Pro`) per category showing price, tier badge, `Buy` / `Equip` / `Unequip` / `Equipped` / `Locked` states, and **before-and-after stat bars** (`+delta` preview when hovering/focusing an item).
  - **Visuals Tab:** Paint swatches + custom color picker, plus selectors for **Rims**, **Spoiler**, **Body Kit**, **Decals**, and **Underglow** (with Credit unlock or free/tiered pricing).
- **Responsive Layout:** Desktop side-panel + bottom car strip; mobile stacked layout with scrollable category/item cards and unobstructed 3D preview.

---

## 5. Racing Physics Integration & Noida Balance (`data.ts`, `race.ts`, `engine.ts`)
- `effectiveStats(car, equipped)` sums `car.stats` + equipped `EquipmentItem.stats`, clamped to `0..100`.
- `performanceFor(stats, equipped)` computes `Performance` including `landingStability` (0..0.35) and `impactShield` (0..0.4):
  - **Wall & Bump Impacts (`Race.walls()`, `Race.collide()`):** Speed loss is reduced by `(1 - r.perf.impactShield)`.
  - **Landing Stability (`Race.vertical()`):** Botched/rough landings retain more speed (`0.6 + r.perf.landingStability * 0.6`), and `compression` suspension visual dampens smoothly.
- **Noida City Balance:** Equipment never reduces `topSpeed`, `accel`, or `GRAVITY` / jump `vy` arcs, ensuring all mandatory rooftop jumps remain 100% feasible and balanced.

---

## 6. Save Migration, Edge Cases & Risks
- **Migration (`migrateSave()`):** Legacy `save.upgrades[carId]` levels (`1..5`) automatically grant and equip corresponding `Street` (lvl 1–2), `Sport` (lvl 3–4), or `Pro` (lvl 5) items in `ownedEquipment` / `equippedEquipment` for that car, preserving player progress.
- **Edge Cases:**
  - Insufficient credits: `Buy` disabled and returns `null` in `buyEquipment()`.
  - Duplicate purchase: Prevented in `buyEquipment()`.
  - Incompatible car: Checked via `isEquipmentCompatible(car, item)`.
  - Unequipping: Restores stock stat contribution for that category cleanly.
  - Switching cars: Each car loads its own `ownedEquipment[carId]`, `equippedEquipment[carId]`, and `cosmetics[carId]`.
  - Corrupt JSON / `localStorage` failure: `loadSave()` falls back to `defaultSave()`; `writeSave()` returns `false` and surfaces non-blocking storage warning.
- **Risks & Mitigations:**
  - *Risk:* E2E `e2e/menu.spec.ts` or `e2e/mobile.spec.ts` selectors changing. *Mitigation:* Preserve existing `data-testid="open-garage"`, `car-<id>`, `credits`, `paint`, `back` test IDs and add new test IDs for equipment/visuals.
  - *Risk:* Procedural body kit/spoiler attachments clipping on `Vertex RS` vs. `hatch`/`coupe`/`wedge`. *Mitigation:* Parameterize attachment offsets per `BodyStyle` (`vertex`, `hatch`, `coupe`, `wedge`).
