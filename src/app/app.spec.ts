import { CarRig } from './car3d/car-rig';
import { createVehicleState } from './car3d/game/vehicle.types';

describe('CarRig', () => {
  it('tolerates a model with no named parts', async () => {
    const { Group } = await import('three');
    const rig = new CarRig(new Group());
    expect(() => rig.applyState(createVehicleState(), 0.016, true)).not.toThrow();
  });
});
