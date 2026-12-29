import {
  CarCosmetics,
  CARS,
  carById,
  defaultCosmetics,
  EquipmentCategory,
  equipmentById,
  EquippedMap,
  eventById,
  EVENTS,
  isEquipmentCompatible,
  LEVELS_PER_MAP,
  levelsForMap,
  mapIndex,
  MAX_UPGRADE,
  noUpgrades,
  StatKey,
  TRACKS,
  UPGRADE_COSTS,
  Upgrades,
} from './data';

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
  unlockedCars: string[];
  unlockedMaps: string[];
  completedLevels: string[];
  currentLevelId: string;
  paints: Record<string, string>;
  upgrades: Record<string, Upgrades>;
  ownedEquipment: Record<string, string[]>;
  equippedEquipment: Record<string, EquippedMap>;
  cosmetics: Record<string, CarCosmetics>;
  ownedCosmetics: Record<string, string[]>;
  bestTimes: Record<string, number>; // level id -> seconds
  medals: Record<string, number>; // level id -> best position
  wins: number;
  knockdowns: number;
  settings: Settings;
}

const KEY = 'apex-nitro-save-v1';

const LEGACY_EVENT_MAP: Record<string, string> = {
  e1: 'city-1',
  e2: 'city-2',
  e3: 'city-3',
  e4: 'city-4',
  e5: 'city-5',
  e6: 'desert-1',
};

export function defaultSave(): SaveData {
  return {
    credits: 2000,
    carId: CARS[0].id,
    unlockedCars: [CARS[0].id],
    unlockedMaps: [TRACKS[0].id, 'noida'],
    completedLevels: [],
    currentLevelId: EVENTS[0].id,
    paints: {},
    upgrades: {},
    ownedEquipment: {},
    equippedEquipment: {},
    cosmetics: {},
    ownedCosmetics: {},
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

function migrateSave(raw: Partial<SaveData>): SaveData {
  const base = defaultSave();

  const bestTimes: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw.bestTimes ?? {})) {
    const mapped = LEGACY_EVENT_MAP[k] ?? k;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      bestTimes[mapped] = bestTimes[mapped] ? Math.min(bestTimes[mapped], v) : v;
    }
  }

  const medals: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw.medals ?? {})) {
    const mapped = LEGACY_EVENT_MAP[k] ?? k;
    if (typeof v === 'number' && Number.isFinite(v) && v >= 1) {
      medals[mapped] = medals[mapped] ? Math.min(medals[mapped], v) : v;
    }
  }

  const completedSet = new Set<string>(
    Array.isArray(raw.completedLevels) ? raw.completedLevels.map((id) => LEGACY_EVENT_MAP[id] ?? id) : [],
  );
  for (const [id, pos] of Object.entries(medals)) {
    if (pos <= 3 && eventById(id)) completedSet.add(id);
  }

  const unlockedMapSet = new Set<string>([TRACKS[0].id, 'noida']);
  if (Array.isArray(raw.unlockedMaps)) {
    for (const m of raw.unlockedMaps) {
      if (TRACKS.some((t) => t.id === m)) unlockedMapSet.add(m);
    }
  }
  const campaignTracks = TRACKS.filter((t) => t.id !== 'noida');
  for (let i = 0; i < campaignTracks.length - 1; i++) {
    const fifthId = `${campaignTracks[i].id}-${LEVELS_PER_MAP}`;
    if (completedSet.has(fifthId)) unlockedMapSet.add(campaignTracks[i + 1].id);
  }

  const unlockedCarSet = new Set<string>([CARS[0].id]);
  if (Array.isArray(raw.unlockedCars)) {
    for (const c of raw.unlockedCars) {
      if (CARS.some((spec) => spec.id === c)) unlockedCarSet.add(c);
    }
  }
  // Legacy saves had no unlockedCars array; preserve owned/selected/upgraded cars.
  if (!Array.isArray(raw.unlockedCars)) {
    if (raw.carId && CARS.some((c) => c.id === raw.carId)) unlockedCarSet.add(raw.carId);
    for (const id of Object.keys(raw.upgrades ?? {})) {
      if (CARS.some((c) => c.id === id)) unlockedCarSet.add(id);
    }
  }

  const carId = raw.carId && unlockedCarSet.has(raw.carId) ? raw.carId : CARS[0].id;
  const credits = typeof raw.credits === 'number' && Number.isFinite(raw.credits) && raw.credits >= 0 ? raw.credits : base.credits;
  const wins = typeof raw.wins === 'number' && Number.isFinite(raw.wins) && raw.wins >= 0 ? raw.wins : 0;
  const knockdowns =
    typeof raw.knockdowns === 'number' && Number.isFinite(raw.knockdowns) && raw.knockdowns >= 0 ? raw.knockdowns : 0;

  const ownedEquipment: Record<string, string[]> =
    raw.ownedEquipment && typeof raw.ownedEquipment === 'object' ? { ...raw.ownedEquipment } : {};
  const equippedEquipment: Record<string, EquippedMap> =
    raw.equippedEquipment && typeof raw.equippedEquipment === 'object' ? { ...raw.equippedEquipment } : {};
  const cosmetics: Record<string, CarCosmetics> =
    raw.cosmetics && typeof raw.cosmetics === 'object' ? { ...raw.cosmetics } : {};
  const ownedCosmetics: Record<string, string[]> =
    raw.ownedCosmetics && typeof raw.ownedCosmetics === 'object' ? { ...raw.ownedCosmetics } : {};

  // Migrate legacy stat-level upgrades into equivalent Street/Sport/Pro equipment once
  const legacyStatToCategory: Record<StatKey, EquipmentCategory> = {
    speed: 'engine',
    accel: 'turbo',
    handling: 'tires',
    braking: 'brakes',
    nitro: 'nitro',
  };
  if (raw.upgrades && typeof raw.upgrades === 'object' && !raw.ownedEquipment) {
    for (const [id, up] of Object.entries(raw.upgrades)) {
      if (!up || typeof up !== 'object') continue;
      const owned = new Set<string>(ownedEquipment[id] ?? []);
      const equipped: EquippedMap = { ...equippedEquipment[id] };
      for (const [stat, level] of Object.entries(up) as [StatKey, number][]) {
        if (!level || level <= 0) continue;
        const cat = legacyStatToCategory[stat];
        const tier = level >= 5 ? 'pro' : level >= 3 ? 'sport' : 'street';
        const itemId = `${cat}-${tier}`;
        if (equipmentById(itemId)) {
          owned.add(itemId);
          equipped[cat] = itemId;
        }
      }
      if (owned.size > 0) {
        ownedEquipment[id] = [...owned];
        equippedEquipment[id] = equipped;
      }
    }
  }

  const candidateCurrent = raw.currentLevelId ? (LEGACY_EVENT_MAP[raw.currentLevelId] ?? raw.currentLevelId) : '';
  const merged: SaveData = {
    credits,
    carId,
    unlockedCars: [...unlockedCarSet],
    unlockedMaps: [...unlockedMapSet],
    completedLevels: [...completedSet],
    currentLevelId: EVENTS[0].id,
    paints: raw.paints && typeof raw.paints === 'object' ? { ...raw.paints } : {},
    upgrades: raw.upgrades && typeof raw.upgrades === 'object' ? { ...raw.upgrades } : {},
    ownedEquipment,
    equippedEquipment,
    cosmetics,
    ownedCosmetics,
    bestTimes,
    medals,
    wins,
    knockdowns,
    settings: { ...base.settings, ...raw.settings },
  };

  if (candidateCurrent && isLevelUnlocked(merged, candidateCurrent)) {
    merged.currentLevelId = candidateCurrent;
  } else {
    merged.currentLevelId = nextPlayableLevelId(merged);
  }

  return merged;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const data = JSON.parse(raw) as Partial<SaveData>;
    if (!data || typeof data !== 'object') return defaultSave();
    return migrateSave(data);
  } catch {
    return defaultSave(); // corrupt or blocked storage: start fresh
  }
}

export function writeSave(data: SaveData): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    // private mode / quota: the game still works, progress just is not kept
    return false;
  }
}

export const upgradesFor = (save: SaveData, carId: string): Upgrades => ({ ...noUpgrades(), ...save.upgrades[carId] });

export const ownedEquipmentFor = (save: SaveData, carId: string): string[] => save.ownedEquipment[carId] ?? [];

export const equippedFor = (save: SaveData, carId: string): EquippedMap => ({ ...save.equippedEquipment[carId] });

export const cosmeticsFor = (save: SaveData, carId: string): CarCosmetics => ({
  ...defaultCosmetics(),
  ...save.cosmetics[carId],
});

export function isCosmeticOwned(save: SaveData, carId: string, kind: keyof CarCosmetics, value: string): boolean {
  if (value === 'stock' || value === 'none') return true;
  return (save.ownedCosmetics[carId] ?? []).includes(`${kind}:${value}`);
}

export function buyEquipment(save: SaveData, carId: string, itemId: string): SaveData | null {
  if (!isCarUnlocked(save, carId)) return null;
  const item = equipmentById(itemId);
  const car = carById(carId);
  if (!item || !isEquipmentCompatible(car, item)) return null;
  const owned = ownedEquipmentFor(save, carId);
  if (owned.includes(itemId) || save.credits < item.price) return null;
  return {
    ...save,
    credits: save.credits - item.price,
    ownedEquipment: { ...save.ownedEquipment, [carId]: [...owned, itemId] },
  };
}

export function equipEquipment(save: SaveData, carId: string, itemId: string): SaveData | null {
  if (!isCarUnlocked(save, carId)) return null;
  const item = equipmentById(itemId);
  const car = carById(carId);
  if (!item || !isEquipmentCompatible(car, item)) return null;
  if (!ownedEquipmentFor(save, carId).includes(itemId)) return null;
  return {
    ...save,
    equippedEquipment: {
      ...save.equippedEquipment,
      [carId]: { ...equippedFor(save, carId), [item.category]: itemId },
    },
  };
}

export function unequipEquipment(save: SaveData, carId: string, category: EquipmentCategory): SaveData | null {
  if (!isCarUnlocked(save, carId)) return null;
  const current = equippedFor(save, carId);
  if (!current[category]) return null;
  const next = { ...current };
  delete next[category];
  return {
    ...save,
    equippedEquipment: { ...save.equippedEquipment, [carId]: next },
  };
}

export function buyCosmetic(
  save: SaveData,
  carId: string,
  kind: keyof CarCosmetics,
  value: string,
  price: number,
): SaveData | null {
  if (!isCarUnlocked(save, carId)) return null;
  if (isCosmeticOwned(save, carId, kind, value) || save.credits < price) return null;
  const owned = save.ownedCosmetics[carId] ?? [];
  return {
    ...save,
    credits: save.credits - price,
    ownedCosmetics: { ...save.ownedCosmetics, [carId]: [...owned, `${kind}:${value}`] },
    cosmetics: {
      ...save.cosmetics,
      [carId]: { ...cosmeticsFor(save, carId), [kind]: value },
    },
  };
}

export function setCosmetic(save: SaveData, carId: string, kind: keyof CarCosmetics, value: string): SaveData | null {
  if (!isCarUnlocked(save, carId) || !isCosmeticOwned(save, carId, kind, value)) return null;
  return {
    ...save,
    cosmetics: {
      ...save.cosmetics,
      [carId]: { ...cosmeticsFor(save, carId), [kind]: value },
    },
  };
}

export const paintFor = (save: SaveData, carId: string): string => save.paints[carId] ?? carById(carId).paints[0];

export const isCarUnlocked = (save: SaveData, carId: string): boolean => save.unlockedCars.includes(carId);

export const isMapUnlocked = (save: SaveData, mapId: string): boolean => save.unlockedMaps.includes(mapId);

export const isLevelCompleted = (save: SaveData, levelId: string): boolean => save.completedLevels.includes(levelId);

export function isLevelUnlocked(save: SaveData, levelId: string): boolean {
  const ev = eventById(levelId);
  if (!ev || !isMapUnlocked(save, ev.mapId)) return false;
  if (ev.level === 1) return true;
  return isLevelCompleted(save, `${ev.mapId}-${ev.level - 1}`);
}

export function nextPlayableLevelId(save: SaveData): string {
  const next = EVENTS.find((ev) => isLevelUnlocked(save, ev.id) && !isLevelCompleted(save, ev.id));
  if (next) return next.id;
  // All levels completed or fallback: return last unlocked level or first level
  const unlocked = EVENTS.filter((ev) => isLevelUnlocked(save, ev.id));
  return unlocked[unlocked.length - 1]?.id ?? EVENTS[0].id;
}

export function mapProgress(save: SaveData, mapId: string): { completed: number; total: number } {
  const levels = levelsForMap(mapId);
  const completed = levels.filter((l) => isLevelCompleted(save, l.id)).length;
  return { completed, total: levels.length };
}

/** Purchases a locked car without changing the active selected car. */
export function buyCar(save: SaveData, carId: string): SaveData | null {
  const car = CARS.find((c) => c.id === carId);
  if (!car || isCarUnlocked(save, carId) || save.credits < car.unlockCost) return null;
  return {
    ...save,
    credits: save.credits - car.unlockCost,
    unlockedCars: [...save.unlockedCars, carId],
  };
}

/** Selects an already-unlocked car. */
export function selectUnlockedCar(save: SaveData, carId: string): SaveData | null {
  if (!isCarUnlocked(save, carId)) return null;
  return { ...save, carId };
}

/** Returns the new save, or null if the upgrade is maxed, locked, or unaffordable. */
export function buyUpgrade(save: SaveData, carId: string, stat: StatKey): SaveData | null {
  if (!isCarUnlocked(save, carId)) return null;
  const up = upgradesFor(save, carId);
  const level = up[stat];
  if (level >= MAX_UPGRADE || save.credits < UPGRADE_COSTS[level]) return null;
  return {
    ...save,
    credits: save.credits - UPGRADE_COSTS[level],
    upgrades: { ...save.upgrades, [carId]: { ...up, [stat]: level + 1 } },
  };
}

export interface LevelCompletionOutcome {
  save: SaveData;
  creditsEarned: number;
  isNewBest: boolean;
  newlyUnlockedMap: string | null;
  campaignCompleted: boolean;
}

export function applyRaceCompletion(
  save: SaveData,
  eventId: string,
  position: number,
  time: number,
  knockdowns: number,
  stunts: number,
  score: number,
  reward: number,
): LevelCompletionOutcome {
  const ev = eventById(eventId);
  const place = [1, 0.65, 0.45][position - 1] ?? 0.2;
  const creditsEarned = Math.round(reward * place + knockdowns * 150 + stunts * 100 + score / 40);
  const isNewBest = !save.bestTimes[eventId] || time < save.bestTimes[eventId];
  const passed = position <= 3;

  const completedSet = new Set(save.completedLevels);
  if (passed) completedSet.add(eventId);

  const unlockedMapSet = new Set(save.unlockedMaps);
  let newlyUnlockedMap: string | null = null;
  let campaignCompleted = false;

  if (passed && ev && ev.level === LEVELS_PER_MAP && ev.mapId !== 'noida') {
    const campaignTracks = TRACKS.filter((t) => t.id !== 'noida');
    const idx = campaignTracks.findIndex((t) => t.id === ev.mapId);
    if (idx >= 0 && idx < campaignTracks.length - 1) {
      const nextMapId = campaignTracks[idx + 1].id;
      if (!unlockedMapSet.has(nextMapId)) {
        unlockedMapSet.add(nextMapId);
        newlyUnlockedMap = nextMapId;
      }
    } else if (idx === campaignTracks.length - 1) {
      campaignCompleted = true;
    }
  }

  const nextSave: SaveData = {
    ...save,
    credits: save.credits + creditsEarned,
    wins: save.wins + (position === 1 ? 1 : 0),
    knockdowns: save.knockdowns + knockdowns,
    completedLevels: [...completedSet],
    unlockedMaps: [...unlockedMapSet],
    bestTimes: isNewBest ? { ...save.bestTimes, [eventId]: time } : save.bestTimes,
    medals: { ...save.medals, [eventId]: Math.min(position, save.medals[eventId] ?? 99) },
  };

  nextSave.currentLevelId = nextPlayableLevelId(nextSave);

  return {
    save: nextSave,
    creditsEarned,
    isNewBest,
    newlyUnlockedMap,
    campaignCompleted,
  };
}
