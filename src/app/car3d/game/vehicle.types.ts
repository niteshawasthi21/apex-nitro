/**
 * The seam between driving physics and visuals. Physics produces a VehicleState;
 * CarRig draws it. Neither side imports the other.
 */
export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. 1 (left)
}

export interface VehicleState {
  /** World position of the car origin (centre, ground level). */
  position: { x: number; y: number; z: number };
  /** Yaw in radians; 0 = facing +Z. */
  heading: number;
  /** Signed forward speed in m/s. */
  speed: number;
  /** Front wheel angle in radians. */
  steerAngle: number;
  /** Vertical wheel travel in metres, order FL, FR, RL, RR. Positive = compressed. */
  suspension: [number, number, number, number];
  bodyPitch: number;
  bodyRoll: number;
  braking: boolean;
}

export interface VehicleController {
  /** Advance by dt seconds. Put acceleration, grip, suspension and collisions here. */
  update(dt: number, input: VehicleInput): VehicleState;
}

export const createVehicleState = (): VehicleState => ({
  position: { x: 0, y: 0, z: 0 },
  heading: 0,
  speed: 0,
  steerAngle: 0,
  suspension: [0, 0, 0, 0],
  bodyPitch: 0,
  bodyRoll: 0,
  braking: false,
});

export const speedKmh = (state: VehicleState): number => Math.abs(state.speed) * 3.6;
