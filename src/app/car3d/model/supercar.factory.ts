import { Group, Mesh } from 'three';
import { buildShell } from './body';
import { buildCabin, buildDetails } from './details';
import { DIMENSIONS } from './dimensions';
import { PartBin } from './geometry-utils';
import { createCarMaterials } from './materials';
import { buildWheel, createWheelMaterials } from './wheels';

export interface SupercarOptions {
  paint?: string;
  /** 1 = desktop, ~0.6 = mobile. Scales tessellation. */
  detail?: number;
}

/**
 * Builds the original "Vertex RS" supercar. Pure visuals: no lights, camera or physics.
 * Hierarchy: supercar / chassis (sprung mass) + wheel_FL, wheel_FR, wheel_RL, wheel_RR.
 */
export function buildSupercar({ paint = '#c4121c', detail = 1 }: SupercarOptions = {}): Group {
  const car = new Group();
  car.name = 'supercar';

  const materials = createCarMaterials(paint);
  const bin = new PartBin();
  buildShell(bin, materials, detail);
  buildCabin(bin, materials);
  buildDetails(bin, materials);
  car.add(bin.build('chassis'));

  const wheelMaterials = createWheelMaterials();
  for (const spec of DIMENSIONS.wheels) {
    const wheel = buildWheel(spec.id, spec.radius, spec.width, wheelMaterials, detail);
    wheel.position.set(spec.x, spec.radius, spec.z);
    // Right-hand wheels are turned around so the face points outwards. The geometry is
    // rotated (not the node) so that spin.rotation.x means "roll forward" on every wheel.
    if (spec.x < 0) {
      wheel.traverse((o) => {
        if (o instanceof Mesh) o.geometry.rotateY(Math.PI);
      });
    }
    car.add(wheel);
  }
  return car;
}
