import { createVehicleState, VehicleController, VehicleInput, VehicleState } from './vehicle.types';

/**
 * Stationary "rolling road": wheels, steering and speedometer respond, the car stays put.
 * Replace with your physics controller (cannon-es, Rapier, or custom) in the game.
 */
export class ShowroomController implements VehicleController {
  private readonly state = createVehicleState();

  update(dt: number, input: VehicleInput): VehicleState {
    const s = this.state;
    const target = input.throttle * 90; // m/s
    const rate = input.brake > 0 ? 45 * input.brake : target > s.speed ? 14 : 8;
    const goal = input.brake > 0 ? 0 : target;
    s.speed += Math.sign(goal - s.speed) * Math.min(Math.abs(goal - s.speed), rate * dt);
    s.steerAngle += (input.steer * 0.52 - s.steerAngle) * Math.min(1, dt * 8);
    s.braking = input.brake > 0;
    return s;
  }
}
