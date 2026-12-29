# Delta Spec: Garage Equipment & Visual Customization

## 1. Equipment System (`data.ts`, `save.ts`)
- **Categories (8):** `engine`, `turbo`, `transmission`, `nitro`, `tires`, `brakes`, `suspension`, `chassis`.
- **Tiers (3):** `street`, `sport`, `pro` per category.
- **Per-Car Ownership & Installation:** `SaveData.ownedEquipment[carId]` and `SaveData.equippedEquipment[carId]` persist independently for each car.
- **Guards:** Purchasing MUST reject insufficient credits, duplicate purchases, and incompatible cars; equipping MUST require ownership. Unequipping restores stock category contribution.
- **Migration:** `migrateSave()` converts legacy `SaveData.upgrades` into owned/equipped equipment without losing player progress.

## 2. Visual Customization (`cars.ts`, `car-rig.ts`)
- **Supported Options:** Paint color, wheel/rim finish, spoiler, body kit, decals, and neon underglow, rendered on the 3D car in both Garage showroom and active races across all 4 `BodyStyle`s (`hatch`, `coupe`, `wedge`, `vertex`).

## 3. Physics Integration (`race.ts`)
- Equipped items modify `Stats` (`speed`, `accel`, `handling`, `braking`, `nitro`) plus `landingStability` (Suspension) and `impactShield` (Chassis Protection).
- Equipment upgrades MUST NOT reduce stock `Kestrel GT` top speed or break mandatory rooftop jump feasibility on `Noida City`.

## 4. Garage UI/UX (`garage.component.ts`)
- Displays interactive 3D car preview, `Credits` balance, category navigation, tier cards with price/owned/equipped/locked states, and before-and-after stat comparison bars on desktop and mobile.
