/** Static game data. Pure values: safe to import from UI, simulation and renderer. */

export type StatKey = 'speed' | 'accel' | 'handling' | 'nitro';
export const STAT_KEYS: StatKey[] = ['speed', 'accel', 'handling', 'nitro'];
export const STAT_LABELS: Record<StatKey, string> = {
  speed: 'Top Speed',
  accel: 'Acceleration',
  handling: 'Handling',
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
  stats: Stats;
  paints: string[];
}

export const CARS: CarSpec[] = [
  {
    id: 'kestrel',
    name: 'Kestrel GT',
    cls: 'D',
    body: 'hatch',
    stats: { speed: 46, accel: 55, handling: 66, nitro: 45 },
    paints: ['#f5a623', '#14b8a6', '#e8ecf4', '#2f6bff'],
  },
  {
    id: 'marlin',
    name: 'Marlin RT',
    cls: 'C',
    body: 'coupe',
    stats: { speed: 58, accel: 62, handling: 62, nitro: 57 },
    paints: ['#1d4ed8', '#dc2626', '#111827', '#84cc16'],
  },
  {
    id: 'solace',
    name: 'Solace X',
    cls: 'B',
    body: 'wedge',
    stats: { speed: 71, accel: 70, handling: 58, nitro: 70 },
    paints: ['#7c3aed', '#e11d48', '#0ea5e9', '#d4d4d8'],
  },
  {
    id: 'vertex-rs',
    name: 'Vertex RS',
    cls: 'S',
    body: 'vertex',
    stats: { speed: 82, accel: 80, handling: 72, nitro: 80 },
    paints: ['#c4121c', '#0b47b5', '#0f1115', '#f4f4f5'],
  },
];

export const carById = (id: string): CarSpec => CARS.find((c) => c.id === id) ?? CARS[0];

export const noUpgrades = (): Upgrades => ({ speed: 0, accel: 0, handling: 0, nitro: 0 });

export function effectiveStats(car: CarSpec, up: Upgrades): Stats {
  const stat = (k: StatKey) => Math.min(100, car.stats[k] + up[k] * UPGRADE_STEP);
  return { speed: stat('speed'), accel: stat('accel'), handling: stat('handling'), nitro: stat('nitro') };
}

/** Converts 0..100 stats into the physical figures the simulation uses. */
export interface Performance {
  topSpeed: number; // m/s
  accel: number; // m/s^2
  turn: number; // rad/s of heading change at full lock
  nitroBonus: number; // extra m/s while boosting
  nitroDrain: number; // bar per second
}

export function performanceFor(s: Stats): Performance {
  return {
    topSpeed: 48 + s.speed * 0.42,
    accel: 13 + s.accel * 0.2,
    turn: 0.75 + s.handling * 0.008,
    nitroBonus: 13 + s.nitro * 0.11,
    nitroDrain: 0.3 - s.nitro * 0.0013,
  };
}

export type Biome = 'metro' | 'coast';

export interface TrackDef {
  id: string;
  name: string;
  biome: Biome;
  blurb: string;
  radius: number;
  /** [harmonic, amplitude, phase] applied to the radius of the loop. */
  shape: [number, number, number][];
  hills: [number, number, number][];
}

export const TRACKS: TrackDef[] = [
  {
    id: 'metro',
    name: 'Neon Metropolis',
    biome: 'metro',
    blurb: 'Night sprint between towers. Tight sweepers and a high-speed cut-through.',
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
    id: 'coast',
    name: 'Coastal Highway',
    biome: 'coast',
    blurb: 'Sunset run along the cliffs. Long banked turns and big elevation changes.',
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
];

export const trackById = (id: string): TrackDef => TRACKS.find((t) => t.id === id) ?? TRACKS[0];

export interface RaceEvent {
  id: string;
  name: string;
  trackId: string;
  laps: number;
  rivals: number;
  /** AI pace as a fraction of the player's car. */
  skill: number;
  reward: number;
}

export const EVENTS: RaceEvent[] = [
  { id: 'e1', name: 'Ignition', trackId: 'metro', laps: 1, rivals: 5, skill: 0.93, reward: 1500 },
  { id: 'e2', name: 'Salt Air', trackId: 'coast', laps: 1, rivals: 5, skill: 0.95, reward: 1900 },
  { id: 'e3', name: 'Night Shift', trackId: 'metro', laps: 2, rivals: 5, skill: 0.97, reward: 2600 },
  { id: 'e4', name: 'Cliffhanger', trackId: 'coast', laps: 2, rivals: 6, skill: 0.985, reward: 3200 },
  { id: 'e5', name: 'Voltage', trackId: 'metro', laps: 3, rivals: 6, skill: 1.0, reward: 4200 },
  { id: 'e6', name: 'Apex Final', trackId: 'coast', laps: 3, rivals: 7, skill: 1.015, reward: 6000 },
];

export const RIVAL_NAMES = ['Nyx', 'Torque', 'Blaze', 'Kaito', 'Rook', 'Vega', 'Onyx'];

export const ordinal = (n: number): string =>
  n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

export function formatTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
