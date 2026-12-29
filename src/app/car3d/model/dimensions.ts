/** Metres. +Z is forward, +Y is up. Shared by the model and (later) the physics. */
export const DIMENSIONS = {
  length: 4.72,
  width: 2.08, // bodywork; mirrors reach 2.44
  height: 1.19,
  wheelbase: 2.7,
  arches: [
    { z: 1.38, y: 0.35, radius: 0.425 },
    { z: -1.32, y: 0.36, radius: 0.445 },
  ],
  wheels: [
    { id: 'FL', x: 0.855, z: 1.38, radius: 0.352, width: 0.27, front: true },
    { id: 'FR', x: -0.855, z: 1.38, radius: 0.352, width: 0.27, front: true },
    { id: 'RL', x: 0.845, z: -1.32, radius: 0.372, width: 0.33, front: false },
    { id: 'RR', x: -0.845, z: -1.32, radius: 0.372, width: 0.33, front: false },
  ],
} as const;
