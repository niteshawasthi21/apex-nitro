import { Object3D } from 'three';
import { buildSupercar, SupercarOptions } from './model/supercar.factory';

export interface CarDefinition {
  id: string;
  name: string;
  paint: string;
  /** Figures for your physics and menus. */
  stats: { topSpeedKmh: number; zeroTo100: number; massKg: number; powerHp: number };
  /** Either a procedural builder or a GLB url (served from /public). */
  build?: (options: SupercarOptions) => Object3D;
  modelUrl?: string;
}

/** Add more cars here; the component and UI pick them up automatically. */
export const CAR_CATALOG: CarDefinition[] = [
  {
    id: 'vertex-rs',
    name: 'Vertex RS',
    paint: '#c4121c',
    stats: { topSpeedKmh: 324, zeroTo100: 2.9, massKg: 1420, powerHp: 720 },
    build: buildSupercar,
  },
  // { id: 'my-car', name: 'My GLB Car', paint: '#1565c0', modelUrl: 'models/my-car.glb', stats: {...} },
];
