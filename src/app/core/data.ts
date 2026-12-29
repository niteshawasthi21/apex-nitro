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

export type EquipmentCategory =
  | 'engine'
  | 'turbo'
  | 'transmission'
  | 'nitro'
  | 'tires'
  | 'brakes'
  | 'suspension'
  | 'chassis';

export type EquipmentTier = 'street' | 'sport' | 'pro';

export interface EquipmentItem {
  id: string;
  category: EquipmentCategory;
  tier: EquipmentTier;
  name: string;
  description: string;
  price: number;
  compatibleClasses?: ('D' | 'C' | 'B' | 'S')[];
  stats: Partial<Stats>;
  modifiers?: { landingStability?: number; impactShield?: number };
}

export const EQUIPMENT_CATEGORIES: { key: EquipmentCategory; label: string }[] = [
  { key: 'engine', label: 'Engine' },
  { key: 'turbo', label: 'Turbo' },
  { key: 'transmission', label: 'Gearbox' },
  { key: 'nitro', label: 'Nitro' },
  { key: 'tires', label: 'Tires' },
  { key: 'brakes', label: 'Brakes' },
  { key: 'suspension', label: 'Suspension' },
  { key: 'chassis', label: 'Chassis' },
];

export const EQUIPMENT_CATALOG: EquipmentItem[] = [
  // Engine
  { id: 'engine-street', category: 'engine', tier: 'street', name: 'Street Intake & ECU', description: 'Refined air intake and street ECU tune.', price: 800, stats: { speed: 4, accel: 3 } },
  { id: 'engine-sport', category: 'engine', tier: 'sport', name: 'Sport Forged Internals', description: 'Lightweight pistons and high-flow headers.', price: 1600, stats: { speed: 8, accel: 6 } },
  { id: 'engine-pro', category: 'engine', tier: 'pro', name: 'Pro Race Block', description: 'Full race-spec engine calibration for maximum velocity.', price: 3200, stats: { speed: 13, accel: 10 } },
  // Turbocharger
  { id: 'turbo-street', category: 'turbo', tier: 'street', name: 'Street Twin-Scroll', description: 'Quick-spooling street turbocharger.', price: 750, stats: { accel: 5, speed: 2 } },
  { id: 'turbo-sport', category: 'turbo', tier: 'sport', name: 'Sport Ball-Bearing Turbo', description: 'Higher boost pressure through mid-range.', price: 1550, stats: { accel: 9, speed: 5 } },
  { id: 'turbo-pro', category: 'turbo', tier: 'pro', name: 'Pro Twin-Turbo Kit', description: 'Twin high-pressure turbos for explosive launch.', price: 3100, stats: { accel: 14, speed: 8 } },
  // Transmission
  { id: 'transmission-street', category: 'transmission', tier: 'street', name: 'Street Short-Shift', description: 'Crisper gear ratios for city sprints.', price: 700, stats: { accel: 3, handling: 3 } },
  { id: 'transmission-sport', category: 'transmission', tier: 'sport', name: 'Sport Dual-Clutch', description: 'Rapid paddle-shift transmission.', price: 1500, stats: { accel: 6, handling: 6 } },
  { id: 'transmission-pro', category: 'transmission', tier: 'pro', name: 'Pro Sequential Gearbox', description: 'Zero-lag motorsport sequential drive.', price: 2900, stats: { accel: 9, handling: 9 } },
  // Nitro
  { id: 'nitro-street', category: 'nitro', tier: 'street', name: 'Street Dry Shot', description: 'Clean nitrous purge for longer boost.', price: 700, stats: { nitro: 6 } },
  { id: 'nitro-sport', category: 'nitro', tier: 'sport', name: 'Sport Wet Injection', description: 'High-pressure injectors increase shockwave sustain.', price: 1450, stats: { nitro: 12 } },
  { id: 'nitro-pro', category: 'nitro', tier: 'pro', name: 'Pro Cryo Nitro Core', description: 'Maximum tank efficiency and boost output.', price: 2800, stats: { nitro: 18 } },
  // Tires
  { id: 'tires-street', category: 'tires', tier: 'street', name: 'Street Performance Radial', description: 'Extra cornering bite on asphalt and concrete.', price: 750, stats: { handling: 5, braking: 3 } },
  { id: 'tires-sport', category: 'tires', tier: 'sport', name: 'Sport Semi-Slicks', description: 'Soft compound grip for tight apexes.', price: 1550, stats: { handling: 9, braking: 6 } },
  { id: 'tires-pro', category: 'tires', tier: 'pro', name: 'Pro Racing Slicks', description: 'Maximum lateral traction and drift control.', price: 3000, stats: { handling: 14, braking: 9 } },
  // Brakes
  { id: 'brakes-street', category: 'brakes', tier: 'street', name: 'Street Slotted Rotors', description: 'Consistent stopping power into hairpins.', price: 650, stats: { braking: 6 } },
  { id: 'brakes-sport', category: 'brakes', tier: 'sport', name: 'Sport 6-Piston Calipers', description: 'Late-braking confidence at high speed.', price: 1400, stats: { braking: 12 } },
  { id: 'brakes-pro', category: 'brakes', tier: 'pro', name: 'Pro Carbon-Ceramic', description: 'Fade-free motorsport braking.', price: 2700, stats: { braking: 18 } },
  // Suspension
  { id: 'suspension-street', category: 'suspension', tier: 'street', name: 'Street Coilovers', description: 'Tuned dampers improve cornering and jump landings.', price: 750, stats: { handling: 3 }, modifiers: { landingStability: 0.12 } },
  { id: 'suspension-sport', category: 'suspension', tier: 'sport', name: 'Sport Inverted Shocks', description: 'Absorbs heavy rooftop drops with minimal speed loss.', price: 1550, stats: { handling: 6 }, modifiers: { landingStability: 0.24 } },
  { id: 'suspension-pro', category: 'suspension', tier: 'pro', name: 'Pro Active Dampers', description: 'Elite bump absorption and landing stability.', price: 2950, stats: { handling: 9 }, modifiers: { landingStability: 0.35 } },
  // Chassis Protection
  { id: 'chassis-street', category: 'chassis', tier: 'street', name: 'Street Roll Bar', description: 'Reinforced frame reduces wall-scrape slowdown.', price: 700, stats: { braking: 2 }, modifiers: { impactShield: 0.14 } },
  { id: 'chassis-sport', category: 'chassis', tier: 'sport', name: 'Sport Carbon Bracing', description: 'Rigid monocoque protects speed on rival bumps.', price: 1500, stats: { braking: 4 }, modifiers: { impactShield: 0.28 } },
  { id: 'chassis-pro', category: 'chassis', tier: 'pro', name: 'Pro Titanium Cage', description: 'Maximum impact resistance in traffic and barriers.', price: 2850, stats: { braking: 6 }, modifiers: { impactShield: 0.4 } },
];

export const equipmentById = (id: string): EquipmentItem | undefined => EQUIPMENT_CATALOG.find((e) => e.id === id);

export const equipmentForCategory = (category: EquipmentCategory): EquipmentItem[] =>
  EQUIPMENT_CATALOG.filter((e) => e.category === category);

export const isEquipmentCompatible = (car: CarSpec, item: EquipmentItem): boolean =>
  !item.compatibleClasses || item.compatibleClasses.includes(car.cls);

export type EquippedMap = Partial<Record<EquipmentCategory, string>>;

export type RimStyle = 'stock' | 'matte-black' | 'gold' | 'cyan' | 'crimson';
export type SpoilerStyle = 'stock' | 'lip' | 'gt-wing' | 'carbon';
export type BodyKitStyle = 'stock' | 'street' | 'pro';
export type DecalStyle = 'none' | 'single-stripe' | 'dual-stripe' | 'side-flash';
export type UnderglowColor = 'none' | 'cyan' | 'purple' | 'amber' | 'crimson' | 'emerald';

export interface CarCosmetics {
  rims: RimStyle;
  spoiler: SpoilerStyle;
  bodyKit: BodyKitStyle;
  decal: DecalStyle;
  underglow: UnderglowColor;
}

export const defaultCosmetics = (): CarCosmetics => ({
  rims: 'stock',
  spoiler: 'stock',
  bodyKit: 'stock',
  decal: 'none',
  underglow: 'none',
});

export interface CosmeticOption<T extends string = string> {
  id: T;
  label: string;
  price: number;
  swatch?: string;
}

export const RIM_OPTIONS: CosmeticOption<RimStyle>[] = [
  { id: 'stock', label: 'Alloy', price: 0, swatch: '#b8bec8' },
  { id: 'matte-black', label: 'Matte Black', price: 400, swatch: '#1c1f24' },
  { id: 'gold', label: 'Forged Gold', price: 750, swatch: '#eab308' },
  { id: 'cyan', label: 'Neon Cyan', price: 900, swatch: '#00e5ff' },
  { id: 'crimson', label: 'Track Red', price: 900, swatch: '#ef4444' },
];

export const SPOILER_OPTIONS: CosmeticOption<SpoilerStyle>[] = [
  { id: 'stock', label: 'Stock', price: 0 },
  { id: 'lip', label: 'Street Lip', price: 500 },
  { id: 'gt-wing', label: 'GT Wing', price: 1100 },
  { id: 'carbon', label: 'Pro Carbon', price: 1600 },
];

export const BODYKIT_OPTIONS: CosmeticOption<BodyKitStyle>[] = [
  { id: 'stock', label: 'Stock', price: 0 },
  { id: 'street', label: 'Street Aero', price: 850 },
  { id: 'pro', label: 'Pro Widebody', price: 1700 },
];

export const DECAL_OPTIONS: CosmeticOption<DecalStyle>[] = [
  { id: 'none', label: 'None', price: 0 },
  { id: 'single-stripe', label: 'Center Stripe', price: 450 },
  { id: 'dual-stripe', label: 'Twin Racing', price: 650 },
  { id: 'side-flash', label: 'Side Flash', price: 800 },
];

export const UNDERGLOW_OPTIONS: CosmeticOption<UnderglowColor>[] = [
  { id: 'none', label: 'Off', price: 0, swatch: '#1e293b' },
  { id: 'cyan', label: 'Cyan', price: 600, swatch: '#00e5ff' },
  { id: 'purple', label: 'Purple', price: 600, swatch: '#a855f7' },
  { id: 'amber', label: 'Amber', price: 600, swatch: '#f59e0b' },
  { id: 'crimson', label: 'Crimson', price: 600, swatch: '#ff3d71' },
  { id: 'emerald', label: 'Emerald', price: 600, swatch: '#10b981' },
];

function isUpgradesObject(v: Upgrades | EquippedMap): v is Upgrades {
  return typeof (v as Upgrades).speed === 'number';
}

export function effectiveStats(car: CarSpec, upOrEquipped: Upgrades | EquippedMap): Stats {
  if (isUpgradesObject(upOrEquipped)) {
    const stat = (k: StatKey) => Math.min(100, car.stats[k] + upOrEquipped[k] * UPGRADE_STEP);
    return {
      speed: stat('speed'),
      accel: stat('accel'),
      handling: stat('handling'),
      braking: stat('braking'),
      nitro: stat('nitro'),
    };
  }
  const totals: Stats = { ...car.stats };
  for (const itemId of Object.values(upOrEquipped)) {
    if (!itemId) continue;
    const item = equipmentById(itemId);
    if (!item) continue;
    for (const k of STAT_KEYS) {
      totals[k] = Math.min(100, totals[k] + (item.stats[k] ?? 0));
    }
  }
  return totals;
}

/** Converts 0..100 stats + equipped modifiers into the physical figures the simulation uses. */
export interface Performance {
  topSpeed: number; // m/s
  accel: number; // m/s^2
  turn: number; // rad/s of heading change at full lock
  brakeDecel: number; // m/s^2
  nitroBonus: number; // extra m/s while boosting
  nitroDrain: number; // bar per second
  landingStability: number; // 0..0.35
  impactShield: number; // 0..0.4
}

export function performanceFor(s: Stats, equipped?: EquippedMap): Performance {
  let landingStability = 0;
  let impactShield = 0;
  if (equipped) {
    for (const itemId of Object.values(equipped)) {
      const item = itemId ? equipmentById(itemId) : undefined;
      if (item?.modifiers?.landingStability) landingStability = Math.max(landingStability, item.modifiers.landingStability);
      if (item?.modifiers?.impactShield) impactShield = Math.max(impactShield, item.modifiers.impactShield);
    }
  }
  return {
    topSpeed: 48 + s.speed * 0.42,
    accel: 13 + s.accel * 0.2,
    turn: 0.75 + s.handling * 0.008,
    brakeDecel: 28 + s.braking * 0.2,
    nitroBonus: 13 + s.nitro * 0.11,
    nitroDrain: 0.3 - s.nitro * 0.0013,
    landingStability,
    impactShield,
  };
}

export type Biome = 'city' | 'desert' | 'mountain' | 'snow' | 'jungle' | 'noida';

export type TerraceKind = 'residential' | 'industrial' | 'commercial' | 'construction';

export interface RooftopGapSpec {
  /** Fraction (0..1) along the loop where the gap starts. */
  at: number;
  /** Gap width in metres. */
  width: number;
  /** Elevation (m) of the destination terrace after this gap. */
  toElevation: number;
  /** Building type of the destination terrace. */
  kind: TerraceKind;
  rampLen: number;
  rampHeight: number;
  rampHalf: number;
}

export interface RooftopLayout {
  baseElevation: number;
  gaps: RooftopGapSpec[];
}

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
  rooftops?: RooftopLayout;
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
  {
    id: 'noida',
    name: 'Noida City',
    subtitle: 'Skyline Rooftops',
    biome: 'noida',
    blurb: 'Hazy winter sprint across elevated building terraces, industrial sheds, and sky-gaps.',
    accent: '#f59e0b',
    radius: 520,
    shape: [
      [2, 0.12, 0.6],
      [3, 0.06, 1.8],
    ],
    hills: [],
    rooftops: {
      baseElevation: 32,
      gaps: [
        { at: 0.16, width: 18, toElevation: 32, kind: 'industrial', rampLen: 14, rampHeight: 3.0, rampHalf: 7.0 },
        { at: 0.38, width: 20, toElevation: 30, kind: 'residential', rampLen: 14, rampHeight: 3.0, rampHalf: 7.0 },
        { at: 0.60, width: 18, toElevation: 33, kind: 'commercial', rampLen: 14, rampHeight: 3.2, rampHalf: 7.0 },
        { at: 0.82, width: 20, toElevation: 32, kind: 'residential', rampLen: 14, rampHeight: 3.0, rampHalf: 7.0 },
      ],
    },
  },
];

export const NOIDA_LEVEL_TRACKS: Record<string, TrackDef> = {
  'noida-1': TRACKS.find((t) => t.id === 'noida')!,
  'noida-2': {
    id: 'noida',
    name: 'Noida City',
    subtitle: 'Sector Hop',
    biome: 'noida',
    blurb: 'Mixed residential and blue-roof industrial terraces with 4m elevation shifts.',
    accent: '#f59e0b',
    radius: 540,
    shape: [
      [2, 0.14, 1.1],
      [3, 0.07, 2.2],
    ],
    hills: [],
    rooftops: {
      baseElevation: 32,
      gaps: [
        { at: 0.14, width: 20, toElevation: 28, kind: 'industrial', rampLen: 14, rampHeight: 3.0, rampHalf: 6.5 },
        { at: 0.31, width: 22, toElevation: 32, kind: 'residential', rampLen: 14, rampHeight: 3.4, rampHalf: 6.5 },
        { at: 0.49, width: 20, toElevation: 35, kind: 'commercial', rampLen: 14, rampHeight: 3.4, rampHalf: 6.5 },
        { at: 0.72, width: 22, toElevation: 30, kind: 'industrial', rampLen: 14, rampHeight: 3.0, rampHalf: 6.5 },
        { at: 0.88, width: 20, toElevation: 32, kind: 'residential', rampLen: 14, rampHeight: 3.2, rampHalf: 6.5 },
      ],
    },
  },
  'noida-3': {
    id: 'noida',
    name: 'Noida City',
    subtitle: 'Haze Sprint',
    biome: 'noida',
    blurb: 'Commercial towers and staggered rooftop drops through winter morning fog.',
    accent: '#f59e0b',
    radius: 560,
    shape: [
      [2, 0.15, 0.3],
      [4, 0.05, 1.5],
    ],
    hills: [],
    rooftops: {
      baseElevation: 34,
      gaps: [
        { at: 0.12, width: 22, toElevation: 29, kind: 'industrial', rampLen: 14, rampHeight: 3.1, rampHalf: 6.0 },
        { at: 0.27, width: 22, toElevation: 33, kind: 'commercial', rampLen: 14, rampHeight: 4.2, rampHalf: 6.0 },
        { at: 0.44, width: 24, toElevation: 37, kind: 'commercial', rampLen: 14, rampHeight: 4.2, rampHalf: 6.0 },
        { at: 0.59, width: 22, toElevation: 32, kind: 'residential', rampLen: 14, rampHeight: 3.0, rampHalf: 6.0 },
        { at: 0.75, width: 24, toElevation: 30, kind: 'construction', rampLen: 14, rampHeight: 3.1, rampHalf: 6.0 },
        { at: 0.89, width: 22, toElevation: 34, kind: 'residential', rampLen: 14, rampHeight: 4.2, rampHalf: 6.0 },
      ],
    },
  },
  'noida-4': {
    id: 'noida',
    name: 'Noida City',
    subtitle: 'Skyline Leap',
    biome: 'noida',
    blurb: 'Construction kickers and high-elevation commercial rooftop jumps.',
    accent: '#f59e0b',
    radius: 580,
    shape: [
      [2, 0.16, 2.0],
      [3, 0.08, 0.7],
    ],
    hills: [],
    rooftops: {
      baseElevation: 34,
      gaps: [
        { at: 0.11, width: 24, toElevation: 30, kind: 'construction', rampLen: 14, rampHeight: 3.2, rampHalf: 5.5 },
        { at: 0.24, width: 24, toElevation: 34, kind: 'commercial', rampLen: 14, rampHeight: 4.2, rampHalf: 5.5 },
        { at: 0.39, width: 25, toElevation: 38, kind: 'commercial', rampLen: 14, rampHeight: 4.2, rampHalf: 5.5 },
        { at: 0.53, width: 24, toElevation: 32, kind: 'industrial', rampLen: 14, rampHeight: 3.0, rampHalf: 5.5 },
        { at: 0.65, width: 25, toElevation: 36, kind: 'construction', rampLen: 14, rampHeight: 4.2, rampHalf: 5.5 },
        { at: 0.78, width: 24, toElevation: 30, kind: 'residential', rampLen: 14, rampHeight: 3.1, rampHalf: 5.5 },
        { at: 0.90, width: 24, toElevation: 34, kind: 'residential', rampLen: 14, rampHeight: 4.2, rampHalf: 5.5 },
      ],
    },
  },
  'noida-5': {
    id: 'noida',
    name: 'Noida City',
    subtitle: 'Noida Crown',
    biome: 'noida',
    blurb: 'Full 8-gap high-speed rooftop circuit across every sector of Noida.',
    accent: '#f59e0b',
    radius: 600,
    shape: [
      [2, 0.17, 1.4],
      [3, 0.09, 2.6],
      [5, 0.03, 0.5],
    ],
    hills: [],
    rooftops: {
      baseElevation: 34,
      gaps: [
        { at: 0.10, width: 25, toElevation: 30, kind: 'industrial', rampLen: 14, rampHeight: 3.2, rampHalf: 5.2 },
        { at: 0.21, width: 25, toElevation: 34, kind: 'construction', rampLen: 14, rampHeight: 4.2, rampHalf: 5.2 },
        { at: 0.32, width: 26, toElevation: 38, kind: 'commercial', rampLen: 14, rampHeight: 4.2, rampHalf: 5.2 },
        { at: 0.45, width: 25, toElevation: 33, kind: 'residential', rampLen: 14, rampHeight: 3.1, rampHalf: 5.2 },
        { at: 0.56, width: 26, toElevation: 30, kind: 'industrial', rampLen: 14, rampHeight: 3.1, rampHalf: 5.2 },
        { at: 0.69, width: 26, toElevation: 34, kind: 'construction', rampLen: 14, rampHeight: 4.2, rampHalf: 5.2 },
        { at: 0.80, width: 25, toElevation: 38, kind: 'commercial', rampLen: 14, rampHeight: 4.2, rampHalf: 5.2 },
        { at: 0.91, width: 25, toElevation: 34, kind: 'residential', rampLen: 14, rampHeight: 3.3, rampHalf: 5.2 },
      ],
    },
  },
};

export const trackForEvent = (event: RaceEvent): TrackDef => NOIDA_LEVEL_TRACKS[event.id] ?? trackById(event.trackId);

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
  noida: ['Terrace Start', 'Sector Hop', 'Haze Sprint', 'Skyline Leap', 'Noida Crown'],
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
