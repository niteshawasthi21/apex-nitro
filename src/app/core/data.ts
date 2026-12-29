/** Static game data. Pure values: safe to import from UI, simulation and renderer. */

export type StatKey = 'speed' | 'accel' | 'handling' | 'braking' | 'nitro';
export const STAT_KEYS: StatKey[] = ['speed', 'accel', 'handling', 'braking', 'nitro'];
export const STAT_LABELS: Record<StatKey, string> = {
  speed: 'Top Speed',
  accel: 'Acceleration',
  handling: 'Handling',
  braking: 'Braking',
  nitro: 'Nitro',
};
export type Stats = Record<StatKey, number>; // 0..100
export type Upgrades = Record<StatKey, number>; // 0..MAX_UPGRADE

export const MAX_UPGRADE = 5;
export const UPGRADE_COSTS = [800, 1400, 2200, 3200, 4500];
const UPGRADE_STEP = 4;

export type BodyStyle = 'hatch' | 'coupe' | 'wedge' | 'vertex';

export interface CarSpec {
  id: string;
  name: string;
  cls: 'D' | 'C' | 'B' | 'S';
  body: BodyStyle;
  unlockCost: number;
  stats: Stats;
  paints: string[];
}

export const CARS: CarSpec[] = [
  {
    id: 'kestrel',
    name: 'Kestrel GT',
    cls: 'D',
    body: 'hatch',
    unlockCost: 0,
    stats: { speed: 46, accel: 55, handling: 66, braking: 60, nitro: 45 },
    paints: ['#f5a623', '#14b8a6', '#e8ecf4', '#2f6bff'],
  },
  {
    id: 'marlin',
    name: 'Marlin RT',
    cls: 'C',
    body: 'coupe',
    unlockCost: 1500,
    stats: { speed: 58, accel: 62, handling: 62, braking: 66, nitro: 57 },
    paints: ['#1d4ed8', '#dc2626', '#111827', '#84cc16'],
  },
  {
    id: 'solace',
    name: 'Solace X',
    cls: 'B',
    body: 'wedge',
    unlockCost: 3500,
    stats: { speed: 71, accel: 70, handling: 58, braking: 74, nitro: 70 },
    paints: ['#7c3aed', '#e11d48', '#0ea5e9', '#d4d4d8'],
  },
  {
    id: 'vertex-rs',
    name: 'Vertex RS',
    cls: 'S',
    body: 'vertex',
    unlockCost: 6000,
    stats: { speed: 82, accel: 80, handling: 72, braking: 84, nitro: 80 },
    paints: ['#c4121c', '#0b47b5', '#0f1115', '#f4f4f5'],
  },
];

export const carById = (id: string): CarSpec => CARS.find((c) => c.id === id) ?? CARS[0];

export const noUpgrades = (): Upgrades => ({ speed: 0, accel: 0, handling: 0, braking: 0, nitro: 0 });

export function effectiveStats(car: CarSpec, up: Upgrades): Stats {
  const stat = (k: StatKey) => Math.min(100, car.stats[k] + up[k] * UPGRADE_STEP);
  return {
    speed: stat('speed'),
    accel: stat('accel'),
    handling: stat('handling'),
    braking: stat('braking'),
    nitro: stat('nitro'),
  };
}

/** Converts 0..100 stats into the physical figures the simulation uses. */
export interface Performance {
  topSpeed: number; // m/s
  accel: number; // m/s^2
  turn: number; // rad/s of heading change at full lock
  brakeDecel: number; // m/s^2
  nitroBonus: number; // extra m/s while boosting
  nitroDrain: number; // bar per second
}

export function performanceFor(s: Stats): Performance {
  return {
    topSpeed: 48 + s.speed * 0.42,
    accel: 13 + s.accel * 0.2,
    turn: 0.75 + s.handling * 0.008,
    brakeDecel: 28 + s.braking * 0.2,
    nitroBonus: 13 + s.nitro * 0.11,
    nitroDrain: 0.3 - s.nitro * 0.0013,
  };
}

export type Biome = 'city' | 'desert' | 'mountain' | 'snow' | 'jungle';

export interface TrackDef {
  id: string;
  name: string;
  subtitle: string;
  biome: Biome;
  blurb: string;
  accent: string;
  radius: number;
  /** [harmonic, amplitude, phase] applied to the radius of the loop. */
  shape: [number, number, number][];
  hills: [number, number, number][];
}

export const TRACKS: TrackDef[] = [
  {
    id: 'city',
    name: 'City Racing',
    subtitle: 'Neon Metropolis',
    biome: 'city',
    blurb: 'Night sprint between towers. Tight sweepers and a high-speed cut-through.',
    accent: '#00e5ff',
    radius: 520,
    shape: [
      [2, 0.16, 0.4],
      [3, 0.09, 1.9],
      [5, 0.035, 0.7],
    ],
    hills: [
      [2, 7, 0],
      [3, 4, 2.1],
    ],
  },
  {
    id: 'desert',
    name: 'Desert Highway',
    subtitle: 'Sunburst Canyon',
    biome: 'desert',
    blurb: 'Sunset run through red-rock mesas. Long banked turns and open straights.',
    accent: '#ff9a6b',
    radius: 600,
    shape: [
      [2, 0.2, 2.2],
      [4, 0.055, 0.3],
      [5, 0.025, 2.6],
    ],
    hills: [
      [1, 11, 1.2],
      [3, 6, 0.4],
    ],
  },
  {
    id: 'mountain',
    name: 'Mountain Roads',
    subtitle: 'Apex Ridge',
    biome: 'mountain',
    blurb: 'High-altitude switchbacks overlooking misty valleys and steep climbs.',
    accent: '#f59e0b',
    radius: 560,
    shape: [
      [2, 0.15, 1.1],
      [3, 0.11, 0.5],
      [5, 0.04, 2.1],
    ],
    hills: [
      [2, 13, 0.8],
      [3, 7, 1.9],
    ],
  },
  {
    id: 'snow',
    name: 'Snow Tracks',
    subtitle: 'Frostbite Pass',
    biome: 'snow',
    blurb: 'Crisp alpine circuit under aurora skies with sweeping glacial bends.',
    accent: '#7dd3fc',
    radius: 580,
    shape: [
      [2, 0.18, 2.7],
      [3, 0.08, 1.2],
      [4, 0.04, 0.9],
    ],
    hills: [
      [1, 9, 0.3],
      [3, 5, 2.4],
    ],
  },
  {
    id: 'jungle',
    name: 'Jungle Adventure',
    subtitle: 'Canopy Run',
    biome: 'jungle',
    blurb: 'Technical tropical sprint beneath towering canopies and ancient ruins.',
    accent: '#34d399',
    radius: 540,
    shape: [
      [2, 0.14, 0.2],
      [3, 0.1, 2.4],
      [5, 0.045, 1.4],
    ],
    hills: [
      [2, 8, 1.5],
      [4, 5, 0.6],
    ],
  },
];

const LEGACY_TRACK_MAP: Record<string, string> = {
  metro: 'city',
  coast: 'desert',
};

export const trackById = (id: string): TrackDef => {
  const mapped = LEGACY_TRACK_MAP[id] ?? id;
  return TRACKS.find((t) => t.id === mapped) ?? TRACKS[0];
};

export const mapIndex = (mapId: string): number => TRACKS.findIndex((t) => t.id === mapId);

export const LEVELS_PER_MAP = 5;

export interface RaceEvent {
  id: string;
  mapId: string;
  level: number;
  name: string;
  trackId: string;
  laps: number;
  rivals: number;
  /** AI pace as a fraction of the player's car. */
  skill: number;
  reward: number;
}

const LEVEL_NAMES: Record<string, string[]> = {
  city: ['Ignition', 'Neon Alley', 'Skyline Sprint', 'Midnight Run', 'Metro Crown'],
  desert: ['Dust Trail', 'Canyon Heat', 'Mirage Dash', 'Redline Gorge', 'Sunburst Finale'],
  mountain: ['Basecamp', 'Ridge Climb', 'Switchback', 'Cloudline', 'Summit King'],
  snow: ['First Frost', 'Glacier Drift', 'Blizzard Edge', 'Aurora Sprint', 'Zero Kelvin'],
  jungle: ['Canopy Entry', 'Riverbend', 'Temple Run', 'Monsoon Dash', 'Apex Final'],
};

export const EVENTS: RaceEvent[] = TRACKS.flatMap((track, mIdx) => {
  const names = LEVEL_NAMES[track.id] ?? [];
  return Array.from({ length: LEVELS_PER_MAP }, (_, lIdx) => {
    const level = lIdx + 1;
    const globalIndex = mIdx * LEVELS_PER_MAP + lIdx;
    return {
      id: `${track.id}-${level}`,
      mapId: track.id,
      level,
      name: names[lIdx] ?? `Level ${level}`,
      trackId: track.id,
      laps: level <= 2 ? 1 : level <= 4 ? 2 : 3,
      rivals: Math.min(7, 4 + Math.floor((globalIndex + 2) / 5)),
      skill: Number((0.91 + globalIndex * 0.0055).toFixed(4)),
      reward: 1200 + globalIndex * 220,
    };
  });
});

export const eventById = (id: string): RaceEvent | undefined => EVENTS.find((e) => e.id === id);

export const levelsForMap = (mapId: string): RaceEvent[] => EVENTS.filter((e) => e.mapId === mapId);

export const RIVAL_NAMES = ['Nyx', 'Torque', 'Blaze', 'Kaito', 'Rook', 'Vega', 'Onyx'];

export const ordinal = (n: number): string =>
  n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

export function formatTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
