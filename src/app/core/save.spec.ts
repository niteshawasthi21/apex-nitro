import { carById, effectiveStats, EVENTS, performanceFor, TRACKS } from './data';
import {
  applyRaceCompletion,
  buyCar,
  buyCosmetic,
  buyEquipment,
  cosmeticsFor,
  defaultSave,
  equipEquipment,
  equippedFor,
  isCarUnlocked,
  isLevelCompleted,
  isLevelUnlocked,
  isMapUnlocked,
  loadSave,
  ownedEquipmentFor,
  selectUnlockedCar,
  unequipEquipment,
} from './save';

describe('Save and Progression', () => {
  it('starts with Kestrel GT and City Racing Level 1 unlocked', () => {
    const s = defaultSave();
    expect(isCarUnlocked(s, 'kestrel')).toBe(true);
    expect(isCarUnlocked(s, 'marlin')).toBe(false);
    expect(isMapUnlocked(s, 'city')).toBe(true);
    expect(isMapUnlocked(s, 'noida')).toBe(true);
    expect(isMapUnlocked(s, 'desert')).toBe(false);
    expect(isLevelUnlocked(s, 'city-1')).toBe(true);
    expect(isLevelUnlocked(s, 'city-2')).toBe(false);
    expect(s.currentLevelId).toBe('city-1');
  });

  it('separates car purchasing from car selection and prevents invalid buys', () => {
    const s = defaultSave();
    expect(selectUnlockedCar(s, 'marlin')).toBeNull();
    expect(buyCar(s, 'solace')).toBeNull(); // costs 3500, only 2000 credits

    const bought = buyCar(s, 'marlin')!;
    expect(bought).not.toBeNull();
    expect(bought.credits).toBe(500);
    expect(isCarUnlocked(bought, 'marlin')).toBe(true);
    expect(bought.carId).toBe('kestrel'); // still kestrel until explicitly selected
    expect(buyCar(bought, 'marlin')).toBeNull(); // cannot buy twice

    const selected = selectUnlockedCar(bought, 'marlin')!;
    expect(selected.carId).toBe('marlin');
  });

  it('unlocks levels sequentially on podium and unlocks next map after Level 5', () => {
    let s = defaultSave();
    // 4th place does not complete level 1
    const fail = applyRaceCompletion(s, 'city-1', 4, 60, 0, 0, 100, 1200);
    expect(isLevelCompleted(fail.save, 'city-1')).toBe(false);
    expect(isLevelUnlocked(fail.save, 'city-2')).toBe(false);

    // Top 3 unlocks levels 1..5 sequentially
    for (let lv = 1; lv <= 4; lv++) {
      const out = applyRaceCompletion(s, `city-${lv}`, 2, 55, 0, 0, 200, 1200);
      s = out.save;
      expect(isLevelCompleted(s, `city-${lv}`)).toBe(true);
      expect(isLevelUnlocked(s, `city-${lv + 1}`)).toBe(true);
      expect(out.newlyUnlockedMap).toBeNull();
    }

    // Completing Level 5 unlocks Desert Highway
    const out5 = applyRaceCompletion(s, 'city-5', 1, 140, 1, 1, 500, 2000);
    expect(out5.newlyUnlockedMap).toBe('desert');
    expect(isMapUnlocked(out5.save, 'desert')).toBe(true);
    expect(isLevelUnlocked(out5.save, 'desert-1')).toBe(true);
    expect(out5.campaignCompleted).toBe(false);
  });

  it('marks campaign complete after Jungle Level 5', () => {
    const s = defaultSave();
    s.unlockedMaps = TRACKS.map((t) => t.id);
    s.completedLevels = EVENTS.filter((e) => e.id !== 'jungle-5').map((e) => e.id);
    const out = applyRaceCompletion(s, 'jungle-5', 1, 160, 2, 2, 900, 6500);
    expect(out.campaignCompleted).toBe(true);
    expect(out.newlyUnlockedMap).toBeNull();
  });

  it('migrates legacy saves and falls back safely on corrupt storage', () => {
    localStorage.setItem(
      'apex-nitro-save-v1',
      JSON.stringify({
        credits: 4000,
        carId: 'marlin',
        medals: { e1: 1, e5: 2 },
        bestTimes: { e1: 42.5 },
      }),
    );
    const migrated = loadSave();
    expect(isCarUnlocked(migrated, 'marlin')).toBe(true);
    expect(isLevelCompleted(migrated, 'city-1')).toBe(true);
    expect(isLevelCompleted(migrated, 'city-5')).toBe(true);
    expect(isMapUnlocked(migrated, 'desert')).toBe(true);
    expect(migrated.bestTimes['city-1']).toBe(42.5);

    localStorage.setItem('apex-nitro-save-v1', '{not-json');
    expect(loadSave().carId).toBe('kestrel');
  });

  it('buys, equips, unequips equipment per car and computes performance modifiers', () => {
    let s = defaultSave();
    s.credits = 5000;
    // Duplicate / insufficient / locked car guards
    expect(buyEquipment(s, 'marlin', 'engine-street')).toBeNull(); // marlin locked
    expect(equipEquipment(s, 'kestrel', 'engine-street')).toBeNull(); // not owned yet

    s = buyEquipment(s, 'kestrel', 'engine-street')!;
    expect(s.credits).toBe(4200);
    expect(buyEquipment(s, 'kestrel', 'engine-street')).toBeNull(); // duplicate
    expect(ownedEquipmentFor(s, 'kestrel')).toContain('engine-street');

    s = equipEquipment(s, 'kestrel', 'engine-street')!;
    s = buyEquipment(s, 'kestrel', 'suspension-pro')!;
    s = equipEquipment(s, 'kestrel', 'suspension-pro')!;
    const eq = equippedFor(s, 'kestrel');
    const stats = effectiveStats(carById('kestrel'), eq);
    expect(stats.speed).toBe(50); // 46 + 4
    const perf = performanceFor(stats, eq);
    expect(perf.landingStability).toBe(0.35);

    // Unequipping restores stock stat
    s = unequipEquipment(s, 'kestrel', 'engine')!;
    expect(effectiveStats(carById('kestrel'), equippedFor(s, 'kestrel')).speed).toBe(46);
    // Per-car independence
    expect(ownedEquipmentFor(s, 'marlin')).toEqual([]);
  });

  it('migrates legacy upgrades into equipment and persists cosmetics', () => {
    localStorage.setItem(
      'apex-nitro-save-v1',
      JSON.stringify({
        credits: 2000,
        carId: 'kestrel',
        upgrades: { kestrel: { speed: 5, accel: 1, handling: 0, braking: 0, nitro: 0 } },
      }),
    );
    const migrated = loadSave();
    expect(equippedFor(migrated, 'kestrel').engine).toBe('engine-pro');
    expect(equippedFor(migrated, 'kestrel').turbo).toBe('turbo-street');

    const withGlow = buyCosmetic(migrated, 'kestrel', 'underglow', 'cyan', 600)!;
    expect(withGlow.credits).toBe(1400);
    expect(cosmeticsFor(withGlow, 'kestrel').underglow).toBe('cyan');
  });
});
