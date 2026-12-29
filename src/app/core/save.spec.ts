import { EVENTS, TRACKS } from './data';
import {
  applyRaceCompletion,
  buyCar,
  defaultSave,
  isCarUnlocked,
  isLevelCompleted,
  isLevelUnlocked,
  isMapUnlocked,
  loadSave,
  selectUnlockedCar,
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
});
