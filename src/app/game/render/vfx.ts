/** Pooled effects. Every buffer is allocated once; nothing is created while racing. */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  RingGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
} from 'three';

class Particles {
  readonly points: Points;
  private readonly pos: Float32Array;
  private readonly color: Float32Array;
  private readonly data: Float32Array; // size, alpha
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly max: Float32Array;
  private readonly size: Float32Array;
  private readonly grow: Float32Array;
  private readonly drop: Float32Array;
  private next = 0;
  readonly uniforms = { scale: { value: 600 } };

  constructor(
    private readonly capacity: number,
    additive: boolean,
  ) {
    this.pos = new Float32Array(capacity * 3);
    this.color = new Float32Array(capacity * 3);
    this.data = new Float32Array(capacity * 2);
    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.max = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.grow = new Float32Array(capacity);
    this.drop = new Float32Array(capacity);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('tint', new BufferAttribute(this.color, 3).setUsage(DynamicDrawUsage));
    g.setAttribute('data', new BufferAttribute(this.data, 2).setUsage(DynamicDrawUsage));
    const material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        attribute vec3 tint; attribute vec2 data; uniform float scale;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vColor = tint; vAlpha = data.y;
          gl_PointSize = min(180.0, data.x * scale / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vColor; varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          if (r > 1.0) discard;
          gl_FragColor = vec4(vColor, vAlpha * (1.0 - r * r));
        }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
    });
    this.points = new Points(g, material);
    this.points.frustumCulled = false;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: Color, size: number, life: number, grow = 0, drop = 0): void {
    const i = this.next;
    this.next = (i + 1) % this.capacity;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.color[i3] = color.r;
    this.color[i3 + 1] = color.g;
    this.color[i3 + 2] = color.b;
    this.life[i] = this.max[i] = life;
    this.size[i] = size;
    this.grow[i] = grow;
    this.drop[i] = drop;
  }

  update(dt: number): void {
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) {
        this.data[i * 2 + 1] = 0;
        this.data[i * 2] = 0;
        continue;
      }
      this.life[i] -= dt;
      const i3 = i * 3;
      this.vel[i3 + 1] -= this.drop[i] * dt;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const t = Math.max(0, this.life[i] / this.max[i]);
      this.data[i * 2] = this.size[i] + this.grow[i] * (1 - t);
      this.data[i * 2 + 1] = t;
    }
    const a = this.points.geometry.attributes;
    a['position'].needsUpdate = a['tint'].needsUpdate = a['data'].needsUpdate = true;
  }

  clear(): void {
    this.life.fill(0);
    this.update(0);
  }
}

const SKIDS = 500;
const LINES = 90;
const RINGS = 4;

export class Vfx {
  readonly group = new Group();
  private readonly glow = new Particles(1400, true);
  private readonly smoke = new Particles(500, false);
  private readonly skids: InstancedMesh;
  private nextSkid = 0;
  private readonly lines: LineSegments;
  private readonly linePos = new Float32Array(LINES * 6);
  private readonly seeds = new Float32Array(LINES * 3);
  private readonly rings: { mesh: Mesh<RingGeometry, MeshBasicMaterial>; t: number }[] = [];
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly c = new Color();

  constructor(scene: Scene, camera: PerspectiveCamera) {
    this.skids = new InstancedMesh(
      new PlaneGeometry(0.34, 1).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: 0x050506, transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide }),
      SKIDS,
    );
    this.skids.frustumCulled = false;
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < SKIDS; i++) this.skids.setMatrixAt(i, this.m);

    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.linePos, 3).setUsage(DynamicDrawUsage));
    for (let i = 0; i < LINES; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * 6;
      this.seeds.set([Math.cos(a) * r, Math.sin(a) * r * 0.65, Math.random() * 40], i * 3);
    }
    this.lines = new LineSegments(
      g,
      new LineBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }),
    );
    this.lines.frustumCulled = false;
    camera.add(this.lines);

    const ring = new RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2);
    for (let i = 0; i < RINGS; i++) {
      const mesh = new Mesh(
        ring,
        new MeshBasicMaterial({ color: 0xc084fc, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }),
      );
      mesh.visible = false;
      this.rings.push({ mesh, t: 1 });
      this.group.add(mesh);
    }
    this.group.add(this.skids, this.glow.points, this.smoke.points);
    scene.add(this.group);
  }

  setViewport(height: number): void {
    this.glow.uniforms.scale.value = this.smoke.uniforms.scale.value = height * 0.75;
  }

  private jitter(a: number): number {
    return (Math.random() - 0.5) * a;
  }

  /** `vx, vz` = car velocity so the flame trails rather than hangs in the air. */
  flame(p: Vector3, vx: number, vz: number, shock: boolean): void {
    this.c.set(shock ? (Math.random() < 0.6 ? 0xa855f7 : 0xff4fd8) : Math.random() < 0.7 ? 0x22a8ff : 0x9be9ff);
    this.glow.spawn(p.x, p.y, p.z, vx * 0.82 + this.jitter(2), this.jitter(1.2), vz * 0.82 + this.jitter(2), this.c, shock ? 1.1 : 0.7, shock ? 0.16 : 0.11);
  }

  backfire(p: Vector3, vx: number, vz: number): void {
    this.c.set(0xff8a2a);
    for (let i = 0; i < 5; i++) {
      this.glow.spawn(p.x, p.y, p.z, vx * 0.85 + this.jitter(5), this.jitter(3), vz * 0.85 + this.jitter(5), this.c, 0.55, 0.12);
    }
  }

  tyreSmoke(p: Vector3): void {
    this.c.set(0xb7bcc9);
    this.smoke.spawn(p.x + this.jitter(0.4), p.y + 0.2, p.z + this.jitter(0.4), this.jitter(3), 1 + Math.random(), this.jitter(3), this.c, 0.8, 0.7, 2.8);
  }

  sparks(p: Vector3, count: number, color = 0xffc163, spread = 14): void {
    this.c.set(color);
    for (let i = 0; i < count; i++) {
      this.glow.spawn(p.x, p.y + 0.3, p.z, this.jitter(spread), Math.random() * spread * 0.6, this.jitter(spread), this.c, 0.22, 0.25 + Math.random() * 0.35, 0, 26);
    }
  }

  skid(p: Vector3, heading: number, length: number): void {
    this.q.setFromAxisAngle(this.up, heading);
    this.m.compose(this.v.set(p.x, p.y + 0.04, p.z), this.q, this.s.set(1, 1, length));
    this.skids.setMatrixAt(this.nextSkid, this.m);
    this.nextSkid = (this.nextSkid + 1) % SKIDS;
    this.skids.instanceMatrix.needsUpdate = true;
  }

  shockwave(p: Vector3): void {
    const ring = this.rings.reduce((a, b) => (a.t > b.t ? a : b));
    ring.t = 0;
    ring.mesh.position.set(p.x, p.y + 0.5, p.z);
    ring.mesh.visible = true;
    this.sparks(p, 40, 0xd8b4fe, 24);
  }

  /** `intensity` 0..1 drives the speed streaks around the camera. */
  update(dt: number, intensity: number, shock: boolean): void {
    this.glow.update(dt);
    this.smoke.update(dt);
    for (const ring of this.rings) {
      if (ring.t >= 1) continue;
      ring.t += dt * 1.8;
      ring.mesh.scale.setScalar(1 + ring.t * 26);
      ring.mesh.material.opacity = Math.max(0, 1 - ring.t) * 0.6;
      ring.mesh.visible = ring.t < 1;
    }
    const material = this.lines.material as LineBasicMaterial;
    material.opacity = intensity * 0.55;
    material.color.set(shock ? 0xd8b4fe : 0xbfe8ff);
    this.lines.visible = intensity > 0.02;
    if (!this.lines.visible) return;
    for (let i = 0; i < LINES; i++) {
      const i3 = i * 3;
      this.seeds[i3 + 2] = (this.seeds[i3 + 2] + dt * 90 * (0.5 + intensity)) % 40;
      const z = -40 + this.seeds[i3 + 2];
      const x = this.seeds[i3];
      const y = this.seeds[i3 + 1];
      this.linePos.set([x, y, z, x, y, z - 1 - intensity * 4], i * 6);
    }
    this.lines.geometry.attributes['position'].needsUpdate = true;
  }

  clear(): void {
    this.glow.clear();
    this.smoke.clear();
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < SKIDS; i++) this.skids.setMatrixAt(i, this.m);
    this.skids.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      r.t = 1;
      r.mesh.visible = false;
    }
    this.lines.visible = false;
  }
}
