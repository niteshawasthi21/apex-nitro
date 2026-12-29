import { CARS, carById, MAX_UPGRADE, noUpgrades, StatKey, UPGRADE_COSTS, Upgrades } from './data';

export interface Settings {
  master: number;
  sfx: number;
  engine: number;
  controls: 'manual' | 'touchdrive';
  autoAccelerate: boolean;
  quality: 'high' | 'low';
  cameraShake: boolean;
}

export interface SaveData {
  credits: number;
  carId: string;
  paints: Record<string, string>;
  upgrades: Record<string, Upgrades>;
  bestTimes: Record<string, number>; // event id -> seconds
  medals: Record<string, number>; // event id -> best position
  wins: number;
  knockdowns: number;
  settings: Settings;
}

const KEY = 'apex-nitro-save-v1';

export function defaultSave(): SaveData {
  return {
    credits: 2000,
    carId: CARS[0].id,
    paints: {},
    upgrades: {},
    bestTimes: {},
    medals: {},
    wins: 0,
    knockdowns: 0,
    settings: {
      master: 0.7,
      sfx: 0.8,
      engine: 0.6,
      controls: 'manual',
      autoAccelerate: true,
      quality: 'high',
      cameraShake: true,
    },
  };
}

export function loadSave(): SaveData {
  const base = defaultSave();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const data = JSON.parse(raw) as Partial<SaveData>;
    return { ...base, ...data, settings: { ...base.settings, ...data.settings } };
  } catch {
    return base; // corrupt or blocked storage: start fresh
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // private mode / quota: the game still works, progress just is not kept
  }
}

export const upgradesFor = (save: SaveData, carId: string): Upgrades => ({ ...noUpgrades(), ...save.upgrades[carId] });

export const paintFor = (save: SaveData, carId: string): string => save.paints[carId] ?? carById(carId).paints[0];

/** Returns the new save, or null if the upgrade is maxed or unaffordable. */
export function buyUpgrade(save: SaveData, carId: string, stat: StatKey): SaveData | null {
  const up = upgradesFor(save, carId);
  const level = up[stat];
  if (level >= MAX_UPGRADE || save.credits < UPGRADE_COSTS[level]) return null;
  return {
    ...save,
    credits: save.credits - UPGRADE_COSTS[level],
    upgrades: { ...save.upgrades, [carId]: { ...up, [stat]: level + 1 } },
  };
}
