/** Draws one Race: car models, chase camera and effects. Reads the simulation, never writes it. */
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { carById, CarCosmetics } from '../../core/data';
import { CarRig } from '../../car3d/car-rig';
import { disposeObject } from '../../car3d/dispose';
import { createVehicleState } from '../../car3d/game/vehicle.types';
import { Race, Racer } from '../sim/race';
import { Sample } from '../sim/track';
import { buildCar } from './cars';
import { Vfx } from './vfx';
import { World } from './world';

interface Visual {
  racer: Racer;
  rig: CarRig;
  state: ReturnType<typeof createVehicleState>;
  prev: { dist: number; d: number; y: number; psi: number };
  heading: number;
  compression: number;
  lastSpeed: number;
  wasBoosting: boolean;
}

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class RaceView {
  readonly world: World;
  private readonly cars: Visual[];
  private readonly vfx: Vfx;
  private shake = 0;
  private landing = 0;
  private camYaw = 0;
  private camRoll = 0;
  private readonly camPos = new Vector3();
  private readonly focus = new Vector3();
  private readonly look = new Vector3();
  private readonly tmp = new Vector3();
  private readonly sample: Sample = { x: 0, y: 0, z: 0, tx: 0, tz: 1, k: 0, bank: 0, slope: 0 };
  private snap = true;

  constructor(
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly race: Race,
    shadows: boolean,
    private readonly shakeEnabled: boolean,
    playerCosmetics?: CarCosmetics,
  ) {
    this.world = new World(scene, race.track, shadows);
    this.vfx = new Vfx(scene, camera);
    this.cars = race.racers.map((racer) => {
      const rig = buildCar(carById(racer.carId).body, racer.paint, 0.5, racer.isPlayer ? playerCosmetics : undefined);
      scene.add(rig.root);
      return {
        racer,
        rig,
        state: createVehicleState(),
        prev: { dist: racer.dist, d: racer.d, y: 0, psi: 0 },
        heading: 0,
        compression: 0,
        lastSpeed: 0,
        wasBoosting: false,
      };
    });
  }

  setViewport(height: number): void {
    this.vfx.setViewport(height);
  }

  /** Call right before every simulation step, for render interpolation. */
  remember(): void {
    for (const c of this.cars) {
      c.prev.dist = c.racer.dist;
      c.prev.d = c.racer.d;
      c.prev.y = c.racer.y;
      c.prev.psi = c.racer.psi;
    }
  }

  private carPosition(id: number): Vector3 {
    return this.cars.find((c) => c.racer.id === id)!.rig.root.position;
  }

  impact(amount: number): void {
    if (this.shakeEnabled) this.shake = Math.max(this.shake, amount);
  }

  land(): void {
    this.landing = 1;
  }

  snapCamera(): void {
    this.snap = true;
  }

  shockwave(id: number): void {
    this.vfx.shockwave(this.carPosition(id));
  }

  sparks(id: number, count: number, color?: number): void {
    this.vfx.sparks(this.carPosition(id), count, color);
  }

  private updateCar(c: Visual, alpha: number, dt: number): void {
    const r = c.racer;
    const track = this.race.track;
    const dist = c.prev.dist + (r.dist - c.prev.dist) * alpha;
    const d = c.prev.d + (r.d - c.prev.d) * alpha;
    const y = c.prev.y + (r.y - c.prev.y) * alpha;
    const psi = c.prev.psi + (r.psi - c.prev.psi) * alpha;
    const root = c.rig.root;
    const p = track.pointAt(dist, d, y, root.position, this.sample);

    let heading = Math.atan2(p.tx, p.tz) - psi - r.slip - r.spin;
    let pitch = -Math.atan(p.slope);
    let roll = Math.atan(p.bank) + r.roll;
    if (r.ramp) pitch -= Math.atan(r.ramp.height / r.ramp.len);
    else if (r.airborne) pitch -= Math.max(-0.2, Math.min(0.25, r.vy * 0.012));
    if (r.roll) root.position.y += (1 - Math.cos(r.roll)) * 0.7;
    if (r.wrecked > 0) {
      const t = 1 - r.wrecked / 2.2;
      const hop = Math.sin(Math.min(1, t * 1.6) * Math.PI);
      root.position.y += hop * 3;
      roll += Math.min(1, t * 1.6) * Math.PI * 4;
      heading += hop * 1.2;
    }
    root.rotation.set(pitch, heading, roll);
    c.heading = heading;
    // blink while collision-immune after a respawn
    root.visible = r.grace <= 0 || Math.floor(r.grace * 12) % 2 === 0;

    const accel = (r.speed - c.lastSpeed) / Math.max(dt, 1e-3);
    c.lastSpeed = r.speed;
    const s = c.state;
    s.speed = r.speed;
    s.steerAngle = -r.steer * 0.42 + (r.drifting ? r.slip * 0.8 : 0);
    s.bodyPitch += (Math.max(-0.035, Math.min(0.035, -accel * 0.0012)) - s.bodyPitch) * damp(8, dt);
    s.bodyRoll += (-r.steer * Math.min(1, r.speed / 40) * 0.045 - s.bodyRoll) * damp(8, dt);
    c.compression *= Math.exp(-7 * dt);
    const bump = r.airborne ? -0.06 : c.compression * 0.08 + Math.sin(dist * 1.7) * 0.004;
    s.suspension.fill(bump);
    c.rig.applyState(s, dt);
    c.rig.setBrakeLights(r.braking);

    // ---- effects
    const vx = Math.sin(Math.atan2(p.tx, p.tz) - psi) * r.speed;
    const vz = Math.cos(Math.atan2(p.tx, p.tz) - psi) * r.speed;
    const boosting = r.nitroMode !== 'off' || r.boostPad > 0;
    root.updateMatrixWorld();
    if (boosting) {
      for (const x of [0.3, -0.3]) {
        root.localToWorld(this.tmp.set(x, 0.48, -2.5));
        this.vfx.flame(this.tmp, vx, vz, r.nitroMode === 'shockwave');
        this.vfx.flame(this.tmp, vx, vz, r.nitroMode === 'shockwave');
      }
    }
    // exhaust pops when coming off the boost
    if (c.wasBoosting && !boosting) this.vfx.backfire(root.localToWorld(this.tmp.set(0, 0.48, -2.45)), vx, vz);
    c.wasBoosting = boosting;
    if (r.drifting && !r.airborne) {
      for (const x of [0.9, -0.9]) {
        root.localToWorld(this.tmp.set(x, 0, -1.35));
        this.vfx.tyreSmoke(this.tmp);
        this.vfx.skid(this.tmp, Math.atan2(p.tx, p.tz) - psi, Math.max(0.5, r.speed * dt * 1.3));
        if (Math.random() < 0.35) this.vfx.sparks(this.tmp, 1, 0xffa23a, 7);
      }
    }
  }

  /**
   * @param alpha interpolation between the previous and current sim step
   * @param simDt simulated seconds this frame (slowed during slow-motion)
   */
  update(alpha: number, simDt: number, dt: number, time: number): void {
    for (const c of this.cars) this.updateCar(c, alpha, simDt || dt);
    const player = this.cars.find((c) => c.racer.isPlayer)!;
    const r = player.racer;
    this.focus.copy(player.rig.root.position);
    this.updateCamera(player, dt, time);
    this.world.update(simDt, this.focus, r.taken, Math.max(0, Math.floor(r.dist / this.race.track.length)));
    const fast = Math.max(0, (r.speed - 55) / 50);
    const boost = r.nitroMode === 'shockwave' ? 1 : r.nitroMode === 'boost' || r.boostPad > 0 ? 0.65 : fast * 0.4;
    this.vfx.update(simDt, this.race.countdown > 0 || r.wrecked > 0 ? 0 : Math.min(1, boost), r.nitroMode === 'shockwave');
  }

  private updateCamera(player: Visual, dt: number, time: number): void {
    const r = player.racer;
    const cam = this.camera;
    const p = this.race.track.sample(r.dist, this.sample);
    const roadYaw = Math.atan2(p.tx, p.tz);
    const counting = this.race.countdown > 1;
    let fov = 58;

    if (counting) {
      // sweep from the front of the grid round to the chase position
      const t = Math.min(1, Math.max(0, (this.race.countdown - 1) / 3));
      const angle = roadYaw + Math.PI + t * t * 2.6;
      const radius = 8.5 + t * 7;
      this.camPos.set(this.focus.x + Math.sin(angle) * radius, this.focus.y + 2.9 + t * 3.5, this.focus.z + Math.cos(angle) * radius);
      this.look.set(this.focus.x, this.focus.y + 0.8, this.focus.z);
      cam.position.copy(this.camPos);
      cam.up.set(0, 1, 0);
      cam.lookAt(this.look);
      this.camYaw = roadYaw;
      this.snap = false;
    } else {
      // follow the direction of travel, not the drift or spin of the body
      const want = roadYaw - (r.wrecked ? 0 : r.psi * 0.7) - (r.drifting ? r.slip * 0.25 : 0);
      const delta = Math.atan2(Math.sin(want - this.camYaw), Math.cos(want - this.camYaw));
      this.camYaw += this.snap ? delta : delta * damp(6, dt);
      if (r.nitroMode === 'shockwave') fov = 78;
      else if (r.nitroMode === 'boost' || r.boostPad > 0) fov = 68;
      else fov = 58 + Math.min(1, r.speed / 90) * 5;
      const back = 8.2 + (r.nitroMode === 'shockwave' ? 1.1 : 0);
      const airLift = r.airborne ? 0.85 : r.ramp ? 0.35 : 0;
      const height = 3.15 + airLift - this.landing * 0.7;
      this.tmp.set(this.focus.x - Math.sin(this.camYaw) * back, this.focus.y + height, this.focus.z - Math.cos(this.camYaw) * back);
      if (this.snap) this.camPos.copy(this.tmp);
      // spring the position, but never let the car run away from the lens
      this.camPos.lerp(this.tmp, damp(14, dt));
      const lag = this.camPos.distanceTo(this.tmp);
      if (lag > 2) this.camPos.lerp(this.tmp, 1 - 2 / lag);
      cam.position.copy(this.camPos);
      const lookY = r.airborne ? 0.55 : 1.1;
      this.look.set(this.focus.x + Math.sin(this.camYaw) * 5, this.focus.y + lookY, this.focus.z + Math.cos(this.camYaw) * 5);
      this.camRoll += (Math.max(-0.09, Math.min(0.09, p.k * r.speed * 0.09 + r.steer * 0.025)) - this.camRoll) * damp(5, dt);
      cam.up.set(Math.sin(this.camRoll) * -Math.cos(this.camYaw), Math.cos(this.camRoll), Math.sin(this.camRoll) * Math.sin(this.camYaw));
      cam.lookAt(this.look);
      this.snap = false;
    }

    if (this.shake > 0.001) {
      cam.position.x += Math.sin(time * 71) * this.shake * 0.35;
      cam.position.y += Math.sin(time * 93) * this.shake * 0.25;
      cam.rotateZ(Math.sin(time * 57) * this.shake * 0.02);
      this.shake *= Math.exp(-6 * dt);
    }
    this.landing *= Math.exp(-5 * dt);
    const narrow = cam.aspect < 1 ? 1.22 : 1; // keep the road visible on portrait phones
    const target = fov * narrow;
    cam.fov += (target - cam.fov) * damp(target > cam.fov ? 7 : 3, dt);
    cam.updateProjectionMatrix();
    for (const c of this.cars) if (c === player) c.compression = Math.max(c.compression, this.landing);
  }

  dispose(): void {
    disposeObject(this.camera); // speed lines
    this.camera.clear();
    this.vfx.group.removeFromParent();
    disposeObject(this.vfx.group);
    this.world.dispose();
    for (const c of this.cars) {
      c.rig.root.removeFromParent();
      disposeObject(c.rig.root);
    }
    this.scene.fog = null;
  }
}
