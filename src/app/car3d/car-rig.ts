import { Box3, Color, Group, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { VehicleState } from './game/vehicle.types';
import { DIMENSIONS } from './model/dimensions';
import { MATERIAL_NAMES } from './model/materials';

interface Wheel {
  node: Object3D;
  spin: Object3D;
  restY: number;
  radius: number;
  front: boolean;
  angle: number;
}

/**
 * Drives the moving parts of any car that follows the naming contract:
 *   nodes      wheel_FL|FR|RL|RR, each with a child spin_XX, plus optional "chassis"
 *   materials  CarPaint, HeadlightLED, TailLightLED
 * Works for the built-in model and for GLB files alike.
 */
export class CarRig {
  /** Move and rotate this in the world. */
  readonly root = new Group();
  /** Local-space bounds, a ready-made box collider. */
  readonly bounds: Box3;
  private readonly chassis?: Object3D;
  private readonly wheels: (Wheel | undefined)[];
  private readonly paints = new Set<MeshStandardMaterial>();
  private readonly headlights = new Set<MeshStandardMaterial>();
  private readonly taillights = new Set<MeshStandardMaterial>();

  constructor(readonly model: Object3D) {
    this.root.name = 'carRig';
    this.root.add(model);
    this.bounds = new Box3().setFromObject(model);
    this.chassis = model.getObjectByName('chassis');

    this.wheels = DIMENSIONS.wheels.map((spec) => {
      const node = model.getObjectByName(`wheel_${spec.id}`);
      if (!node) return undefined;
      node.rotation.order = 'YXZ';
      const size = new Box3().setFromObject(node).getSize(new Vector3());
      return {
        node,
        spin: node.getObjectByName(`spin_${spec.id}`) ?? node,
        restY: node.position.y,
        radius: size.y / 2 || spec.radius,
        front: spec.front,
        angle: 0,
      };
    });

    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      for (const m of [o.material].flat()) {
        if (m.name === MATERIAL_NAMES.paint) this.paints.add(m);
        if (m.name === MATERIAL_NAMES.headlight) this.headlights.add(m);
        if (m.name === MATERIAL_NAMES.taillight) this.taillights.add(m);
      }
    });
  }

  setPaint(color: string): void {
    this.paints.forEach((m) => m.color.copy(new Color(color)));
  }

  setHeadlights(on: boolean): void {
    this.headlights.forEach((m) => (m.emissiveIntensity = on ? 4 : 0));
  }

  setBrakeLights(on: boolean): void {
    this.taillights.forEach((m) => (m.emissiveIntensity = on ? 2.2 : 0.9));
  }

  /** Visual update only. Position/heading are applied to `root` when `move` is true. */
  applyState(state: VehicleState, dt: number, move = false): void {
    this.wheels.forEach((wheel, i) => {
      if (!wheel) return;
      wheel.angle = (wheel.angle + (state.speed / wheel.radius) * dt) % (Math.PI * 2);
      wheel.spin.rotation.x = wheel.angle;
      wheel.node.rotation.y = wheel.front ? state.steerAngle : 0;
      wheel.node.position.y = wheel.restY + state.suspension[i];
    });
    if (this.chassis) this.chassis.rotation.set(state.bodyPitch, 0, state.bodyRoll);
    if (move) {
      this.root.position.set(state.position.x, state.position.y, state.position.z);
      this.root.rotation.y = state.heading;
    }
  }
}
