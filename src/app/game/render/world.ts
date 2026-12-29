/** Builds the drivable world for one track: road, barriers, props and scenery. */
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { Biome } from '../../core/data';
import { canvasTexture } from '../../car3d/model/materials';
import { disposeObject } from '../../car3d/dispose';
import { HALF_WIDTH, Track } from '../sim/track';
import { glowTexture } from './cars';

const texture = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture => {
  const t = canvasTexture(w, h, draw);
  t.colorSpace = SRGBColorSpace;
  return t;
};

const THEME: Record<
  Biome,
  {
    skyTop: number;
    horizon: number;
    fog: number;
    ground: number;
    rail: number;
    neonLeft: number;
    neonRight: number;
    sun: number;
    sunIntensity: number;
    hemi: readonly [number, number, number];
    lamp: number;
  }
> = {
  city: {
    skyTop: 0x04050d,
    horizon: 0x2a1650,
    fog: 0x160f2e,
    ground: 0x07080f,
    rail: 0x2a2f42,
    neonLeft: 0x00e5ff,
    neonRight: 0xa855f7,
    sun: 0x9bb4ff,
    sunIntensity: 1.3,
    hemi: [0x6a7bd0, 0x14101f, 1.1],
    lamp: 0x8fe9ff,
  },
  desert: {
    skyTop: 0x1b2f6b,
    horizon: 0xff9a6b,
    fog: 0xd9867a,
    ground: 0x7c5c3e,
    rail: 0xb9bfca,
    neonLeft: 0xff3d71,
    neonRight: 0xffc14d,
    sun: 0xffc08a,
    sunIntensity: 2.6,
    hemi: [0xc8d4ff, 0x6b4a3a, 1.2],
    lamp: 0xffd9a0,
  },
  mountain: {
    skyTop: 0x13203d,
    horizon: 0x7da2c8,
    fog: 0x4b6485,
    ground: 0x3b444b,
    rail: 0x6d7785,
    neonLeft: 0xf59e0b,
    neonRight: 0x38bdf8,
    sun: 0xffe4b5,
    sunIntensity: 2.0,
    hemi: [0xa6c4e8, 0x2b333a, 1.15],
    lamp: 0xffd089,
  },
  snow: {
    skyTop: 0x071526,
    horizon: 0x5ea6d6,
    fog: 0x7cb8de,
    ground: 0xddebf7,
    rail: 0x8aa8c4,
    neonLeft: 0x7dd3fc,
    neonRight: 0xa78bfa,
    sun: 0xe0f2fe,
    sunIntensity: 2.2,
    hemi: [0xdbeafe, 0x64748b, 1.3],
    lamp: 0xbae6fd,
  },
  jungle: {
    skyTop: 0x09241d,
    horizon: 0x4ca683,
    fog: 0x1e4d3f,
    ground: 0x1a3324,
    rail: 0x425c4c,
    neonLeft: 0x34d399,
    neonRight: 0xfacc15,
    sun: 0xd9f99d,
    sunIntensity: 1.9,
    hemi: [0x86efac, 0x14261c, 1.2],
    lamp: 0xa7f3d0,
  },
};

/** A strip that follows the road between two lateral edges. */
function ribbon(
  from: number,
  to: number,
  step: number,
  edges: (s: number) => [number, number, number, number], // d0, h0, d1, h1
  track: Track,
  vScale: number,
): BufferGeometry {
  const n = Math.max(1, Math.ceil((to - from) / step));
  const pos = new Float32Array((n + 1) * 6);
  const uv = new Float32Array((n + 1) * 4);
  const index: number[] = [];
  const p = { x: 0, y: 0, z: 0 };
  for (let i = 0; i <= n; i++) {
    const s = from + ((to - from) * i) / n;
    const [d0, h0, d1, h1] = edges(s);
    for (let side = 0; side < 2; side++) {
      track.pointAt(s, side ? d1 : d0, 0, p);
      pos.set([p.x, p.y + (side ? h1 : h0), p.z], i * 6 + side * 3);
      uv.set([side, s / vScale], i * 4 + side * 2);
    }
    if (i < n) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function roadTexture(lanes: number): CanvasTexture {
  const t = texture(512, 512, (c) => {
    c.fillStyle = '#23252c';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const v = 25 + Math.random() * 35;
      c.fillStyle = `rgb(${v},${v},${v + 4})`;
      c.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    c.fillStyle = '#e8ecf6';
    c.fillRect(12, 0, 7, 512);
    c.fillRect(493, 0, 7, 512);
    c.fillStyle = '#9ca5bd';
    for (let l = 1; l < lanes; l++) c.fillRect((512 / lanes) * l - 3, 40, 6, 220);
  });
  t.anisotropy = 16;
  return t;
}

export class World {
  readonly group = new Group();
  private readonly sun: DirectionalLight;
  private readonly bottles: InstancedMesh[] = [];
  private readonly bottleIndex: { mesh: number; slot: number; pos: Vector3 }[] = [];
  private readonly padTexture: CanvasTexture;
  private spin = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly one = new Vector3(1, 1, 1);
  private readonly zero = new Vector3(0, 0, 0);
  private readonly up = new Vector3(0, 1, 0);

  constructor(
    scene: Scene,
    private readonly track: Track,
    shadows: boolean,
  ) {
    const biome = track.def.biome;
    const theme = THEME[biome];
    scene.fog = new Fog(theme.fog, 90, biome === 'city' ? 620 : 800);
    scene.background = new Color(theme.fog);

    this.group.add(new HemisphereLight(...theme.hemi));
    this.sun = new DirectionalLight(theme.sun, theme.sunIntensity);
    this.sun.castShadow = shadows;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    this.group.add(this.sun, this.sun.target);

    this.buildSky(theme.skyTop, theme.horizon);
    this.buildRoad(theme);
    this.buildMarkers();
    this.padTexture = this.buildRampsAndPads();
    this.buildBottles();
    this.buildLamps(theme.lamp);
    if (biome === 'city') this.buildCity();
    else if (biome === 'desert') this.buildDesert();
    else if (biome === 'mountain') this.buildMountain();
    else if (biome === 'snow') this.buildSnow();
    else this.buildJungle();
    scene.add(this.group);
  }

  private buildSky(top: number, horizon: number): void {
    const g = new SphereGeometry(1800, 32, 16);
    const pos = g.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const a = new Color(horizon);
    const b = new Color(top);
    const c = new Color();
    for (let i = 0; i < pos.count; i++) {
      c.copy(a).lerp(b, Math.min(1, Math.max(0, pos.getY(i) / 700)));
      c.toArray(colors, i * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    this.group.add(new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false })));

    const stars: number[] = [];
    for (let i = 0; i < 700; i++) {
      const a2 = Math.random() * Math.PI * 2;
      const h = 250 + Math.random() * 1200;
      stars.push(Math.cos(a2) * 1400, h, Math.sin(a2) * 1400);
    }
    const sg = new BufferGeometry();
    sg.setAttribute('position', new Float32BufferAttribute(stars, 3));
    this.group.add(new Points(sg, new PointsMaterial({ color: 0xdfe8ff, size: 2, sizeAttenuation: false, fog: false })));
  }

  private mesh(geometry: BufferGeometry, material: Material, receive = false): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = receive;
    this.group.add(mesh);
    return mesh;
  }

  private buildRoad(theme: (typeof THEME)[Biome]): void {
    const t = this.track;
    const L = t.length;
    const sc = t.shortcut;
    const W = HALF_WIDTH;
    const asphalt = new MeshStandardMaterial({ map: roadTexture(4), roughness: 0.55, metalness: 0.15, side: DoubleSide });
    const alley = new MeshStandardMaterial({ map: roadTexture(2), color: 0xb9a9ff, roughness: 0.5, side: DoubleSide });
    this.mesh(ribbon(0, L, 3, () => [-W, 0, W, 0], t, 24), asphalt, true);
    const centre = (s: number) => t.shortcutCentre(s) ?? 0;
    this.mesh(ribbon(sc.from, sc.to, 2, (s) => [centre(s) - sc.half, -0.015, centre(s) + sc.half, -0.015], t, 16), alley, true);

    const wall = new MeshStandardMaterial({ color: theme.rail, roughness: 0.5, metalness: 0.5, side: DoubleSide });
    const skirt = new MeshStandardMaterial({ color: 0x15161e, roughness: 0.9, side: DoubleSide });
    const neon = (c: number) => new MeshBasicMaterial({ color: new Color(c).multiplyScalar(1.6), side: DoubleSide });
    const left = neon(theme.neonLeft);
    const right = neon(theme.neonRight);

    const barrier = (from: number, to: number, d: (s: number) => number, glow: Material, supported = true) => {
      this.mesh(ribbon(from, to, 3, (s) => [d(s), 0, d(s), 0.85], t, 6), wall, true);
      this.mesh(ribbon(from, to, 3, (s) => [d(s), 0.85, d(s), 1.02], t, 6), glow);
      if (supported) {
        this.mesh(ribbon(from, to, 9, (s) => [d(s), -(t.sample(s).y - d(s) * t.sample(s).bank), d(s), 0], t, 12), skirt);
      }
    };
    // main-road edges follow the cut-through where the two are joined
    for (const side of [-1, 1] as const) {
      const edge = (s: number) => {
        const c = side === sc.side ? t.shortcutCentre(s) : null;
        const outer = c !== null && Math.abs(c) - sc.half <= W ? Math.max(W, Math.abs(c) + sc.half) : W;
        return side * (outer + 0.15);
      };
      barrier(0, L, edge, side < 0 ? left : right);
    }
    // walls of the separated stretch
    let from = -1;
    let to = -1;
    for (let s = sc.from; s <= sc.to; s += 1) {
      const c = Math.abs(centre(s));
      if (c - sc.half > W) {
        if (from < 0) from = s;
        to = s;
      }
    }
    if (from >= 0) {
      const at = (offset: number) => (s: number) => sc.side * (Math.abs(centre(s)) + offset);
      barrier(from, to, at(-sc.half - 0.15), right);
      barrier(from, to, at(sc.half + 0.15), left);
      barrier(from, to, () => sc.side * (W + 0.15), left, false);
    }

    const ground = new Mesh(new PlaneGeometry(4000, 4000), new MeshStandardMaterial({ color: theme.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.2;
    this.group.add(ground);
  }

  private place(obj: Object3D, s: number, d: number, h: number): void {
    const p = this.track.pointAt(s, d, h, obj.position);
    obj.rotation.order = 'YXZ';
    obj.rotation.set(-Math.atan(p.slope), Math.atan2(p.tx, p.tz), Math.atan(p.bank));
  }

  private sign(text: string, color: string, width: number, height: number): Mesh {
    const map = texture(1024, 128, (c) => {
      c.fillStyle = '#080b12';
      c.fillRect(0, 0, 1024, 128);
      c.strokeStyle = color;
      c.lineWidth = 8;
      c.strokeRect(4, 4, 1016, 120);
      c.fillStyle = color;
      c.font = '700 72px Orbitron, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 512, 68);
    });
    const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map, toneMapped: false }));
    mesh.rotation.y = Math.PI; // face oncoming drivers
    return mesh;
  }

  private buildMarkers(): void {
    const t = this.track;
    const frame = new MeshStandardMaterial({ color: 0x20242f, metalness: 0.7, roughness: 0.4 });
    const gantry = (s: number, text: string, color: string) => {
      const g = new Group();
      for (const x of [-10.2, 10.2]) {
        const post = new Mesh(new BoxGeometry(0.6, 9, 0.6), frame);
        post.position.set(x, 4.5, 0);
        g.add(post);
      }
      const beam = new Mesh(new BoxGeometry(21, 0.6, 0.6), frame);
      beam.position.y = 9;
      const board = this.sign(text, color, 16, 2);
      board.position.set(0, 7.8, -0.35);
      g.add(beam, board);
      this.place(g, s, 0, 0);
      this.group.add(g);
    };
    gantry(0, 'APEX NITRO', '#00e5ff');
    t.checkpoints.forEach((s, i) => gantry(s, `CHECKPOINT ${i + 1}`, '#a855f7'));

    const sc = t.shortcut;
    const board = new Group();
    const face = this.sign(sc.side > 0 ? 'SHORTCUT  ▶▶' : '◀◀  SHORTCUT', '#ffc14d', 9, 1.6);
    board.add(face);
    this.place(board, sc.from + 6, sc.side * 5, 6);
    this.group.add(board);

    // start / finish chequers
    const check = texture(256, 32, (c) => {
      for (let x = 0; x < 16; x++)
        for (let y = 0; y < 2; y++) {
          c.fillStyle = (x + y) % 2 ? '#fff' : '#0a0a0c';
          c.fillRect(x * 16, y * 16, 16, 16);
        }
    });
    this.mesh(
      ribbon(-1.5, 1.5, 1.5, () => [-HALF_WIDTH, 0.03, HALF_WIDTH, 0.03], t, 3),
      new MeshBasicMaterial({ map: check, color: 0x6a6e78, side: DoubleSide }),
    );
  }

  private buildRampsAndPads(): CanvasTexture {
    const t = this.track;
    const chevrons = (color: string, bg: string) =>
      texture(128, 256, (c) => {
        c.fillStyle = bg;
        c.fillRect(0, 0, 128, 256);
        c.strokeStyle = color;
        c.lineWidth = 16;
        for (let y = 20; y < 280; y += 64) {
          c.beginPath();
          c.moveTo(10, y + 30);
          c.lineTo(64, y - 8);
          c.lineTo(118, y + 30);
          c.stroke();
        }
      });
    const flat = new MeshBasicMaterial({ map: chevrons('#00e5ff', '#10202c'), side: DoubleSide });
    const barrel = new MeshBasicMaterial({ map: chevrons('#e879f9', '#22102c'), side: DoubleSide });
    const side = new MeshStandardMaterial({ color: 0x262a36, metalness: 0.6, roughness: 0.4, side: DoubleSide });
    for (const ramp of t.ramps) {
      const end = ramp.s + ramp.len;
      const rise = (s: number) => (ramp.height * (s - ramp.s)) / ramp.len;
      this.mesh(
        ribbon(ramp.s, end, 2, (s) => [ramp.d - ramp.half, rise(s) + 0.03, ramp.d + ramp.half, rise(s) + 0.03], t, ramp.len),
        ramp.kind === 'flat' ? flat : barrel,
      );
      for (const d of [ramp.d - ramp.half, ramp.d + ramp.half]) {
        this.mesh(ribbon(ramp.s, end, 2, (s) => [d, 0, d, rise(s)], t, 4), side);
      }
      this.mesh(
        ribbon(end - 0.2, end, 0.2, () => [ramp.d - ramp.half, 0, ramp.d + ramp.half, 0], t, 1),
        side,
      );
    }
    const map = chevrons('#ffd23f', 'rgba(255,170,0,0.18)');
    const pad = new MeshBasicMaterial({ map, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
    for (const p of t.pads) {
      this.mesh(ribbon(p.s - 4, p.s + 4, 2, () => [p.d - 2, 0.05, p.d + 2, 0.05], t, 4), pad);
    }
    return map;
  }

  private buildBottles(): void {
    const geometry = new CylinderGeometry(0.28, 0.42, 1.2, 10);
    const kinds = [
      { kind: 'blue', color: 0x1fb6ff },
      { kind: 'yellow', color: 0xffc400 },
    ] as const;
    kinds.forEach(({ kind, color }, mi) => {
      const list = this.track.bottles.filter((b) => b.kind === kind);
      const material = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: 0.25 });
      const mesh = new InstancedMesh(geometry, material, list.length);
      mesh.frustumCulled = false;
      this.bottles.push(mesh);
      this.group.add(mesh);
      let slot = 0;
      this.track.bottles.forEach((b, i) => {
        if (b.kind !== kind) return;
        const pos = new Vector3();
        this.track.pointAt(b.s, b.d, 0.9, pos);
        this.bottleIndex[i] = { mesh: mi, slot: slot++, pos };
      });
    });
  }

  private instanced(geometry: BufferGeometry, material: Material, transforms: Matrix4[]): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, transforms.length);
    transforms.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    this.group.add(mesh);
    return mesh;
  }

  private buildLamps(color: number): void {
    const t = this.track;
    const posts: Matrix4[] = [];
    const heads: Matrix4[] = [];
    const glow: number[] = [];
    const p = new Vector3();
    for (let s = 20, i = 0; s < t.length; s += 38, i++) {
      const side = i % 2 ? 1 : -1;
      // skip where a lamp would stand inside the cut-through
      const c = t.shortcutCentre(s);
      if (c !== null && Math.sign(c) === side) continue;
      t.pointAt(s, side * 10.6, 0, p);
      posts.push(new Matrix4().makeTranslation(p.x, p.y + 3.5, p.z));
      t.pointAt(s, side * 9.6, 0, p);
      heads.push(new Matrix4().makeTranslation(p.x, p.y + 7, p.z));
      glow.push(p.x, p.y + 6.9, p.z);
    }
    this.instanced(new CylinderGeometry(0.1, 0.16, 7, 6), new MeshStandardMaterial({ color: 0x333844, metalness: 0.7 }), posts);
    this.instanced(new BoxGeometry(0.9, 0.25, 0.9), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(1.8) }), heads);
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(glow, 3));
    this.group.add(
      new Points(
        g,
        new PointsMaterial({ map: glowTexture(), color, size: 5, transparent: true, opacity: 0.7, blending: AdditiveBlending, depthWrite: false }),
      ),
    );
  }

  /** Random spots beside the road that stay at least `clear` metres from every part of it. */
  private *spots(count: number, near: number, far: number, clear: number): Generator<Vector3> {
    const t = this.track;
    const road: Vector3[] = [];
    for (let s = 0; s < t.length; s += 12) {
      const v = new Vector3();
      t.pointAt(s, 0, 0, v);
      road.push(v);
    }
    const sc = t.shortcut;
    for (let s = sc.from; s < sc.to; s += 12) {
      const v = new Vector3();
      t.pointAt(s, t.shortcutCentre(s) ?? 0, 0, v);
      road.push(v);
    }
    let made = 0;
    for (let tries = 0; tries < count * 8 && made < count; tries++) {
      const s = Math.random() * t.length;
      const d = (Math.random() < 0.5 ? -1 : 1) * (near + Math.random() * (far - near));
      const v = new Vector3();
      t.pointAt(s, d, 0, v);
      v.y = 0;
      if (road.some((r) => (r.x - v.x) ** 2 + (r.z - v.z) ** 2 < clear * clear)) continue;
      made++;
      yield v;
    }
  }

  private buildCity(): void {
    const windows = (accent: string) =>
      texture(128, 256, (c) => {
        c.fillStyle = '#0a0c16';
        c.fillRect(0, 0, 128, 256);
        for (let y = 6; y < 256; y += 14)
          for (let x = 6; x < 128; x += 16) {
            const r = Math.random();
            c.fillStyle = r > 0.78 ? accent : r > 0.66 ? '#ffe6b0' : '#141a2a';
            c.fillRect(x, y, 9, 7);
          }
      });
    const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    for (const accent of ['#00e5ff', '#a855f7', '#ff3d71']) {
      const map = windows(accent);
      const material = new MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.9, roughness: 0.6, metalness: 0.4 });
      const list: Matrix4[] = [];
      for (const v of this.spots(110, 24, 150, 26)) {
        const scale = new Vector3(12 + Math.random() * 14, 22 + Math.random() * 75, 12 + Math.random() * 14);
        list.push(new Matrix4().compose(v, this.q.setFromAxisAngle(this.up, Math.random() * 3), scale));
      }
      this.instanced(box, material, list);
    }
    this.q.identity();
  }

  private buildDesert(): void {
    const sun = new Sprite(new SpriteMaterial({ map: glowTexture(), color: 0xffd9a0, fog: false, depthWrite: false, blending: AdditiveBlending }));
    sun.position.set(-200, 170, -1500);
    sun.scale.setScalar(520);
    this.group.add(sun);

    const rocks: Matrix4[] = [];
    for (const v of this.spots(210, 26, 170, 32)) {
      this.q.setFromAxisAngle(this.up, Math.random() * 6);
      const r = 8 + Math.random() * 22;
      rocks.push(new Matrix4().compose(v, this.q, new Vector3(r, r * (0.5 + Math.random() * 1.1), r)));
    }
    this.instanced(new IcosahedronGeometry(1, 0), new MeshStandardMaterial({ color: 0xa46343, roughness: 1, flatShading: true }), rocks);

    const cacti: Matrix4[] = [];
    for (const v of this.spots(140, 15, 45, 14)) {
      const h = 4 + Math.random() * 4;
      cacti.push(new Matrix4().compose(v, this.q.identity(), new Vector3(1, h, 1)));
    }
    this.instanced(new CylinderGeometry(0.28, 0.36, 1, 6).translate(0, 0.5, 0), new MeshStandardMaterial({ color: 0x3b7a48, roughness: 0.9 }), cacti);
    this.q.identity();
  }

  private buildMountain(): void {
    const peaks: Matrix4[] = [];
    for (const v of this.spots(140, 42, 200, 44)) {
      this.q.setFromAxisAngle(this.up, Math.random() * 6);
      const r = 18 + Math.random() * 28;
      peaks.push(new Matrix4().compose(v, this.q, new Vector3(r, r * (1.2 + Math.random() * 1.4), r)));
    }
    this.instanced(new ConeGeometry(1, 1, 5).translate(0, 0.5, 0), new MeshStandardMaterial({ color: 0x515b66, roughness: 0.95, flatShading: true }), peaks);

    const trunks: Matrix4[] = [];
    const pines: Matrix4[] = [];
    for (const v of this.spots(190, 15, 55, 14)) {
      const h = 6 + Math.random() * 5;
      trunks.push(new Matrix4().compose(v, this.q.identity(), new Vector3(1, h * 0.4, 1)));
      pines.push(new Matrix4().compose(new Vector3(v.x, h * 0.25, v.z), this.q.identity(), new Vector3(2.4, h, 2.4)));
    }
    this.instanced(new CylinderGeometry(0.2, 0.3, 1, 6).translate(0, 0.5, 0), new MeshStandardMaterial({ color: 0x523928, roughness: 1 }), trunks);
    this.instanced(new ConeGeometry(1, 1, 6).translate(0, 0.5, 0), new MeshStandardMaterial({ color: 0x1e4d35, roughness: 0.9, flatShading: true }), pines);
    this.q.identity();
  }

  private buildSnow(): void {
    const glaciers: Matrix4[] = [];
    for (const v of this.spots(140, 40, 190, 42)) {
      this.q.setFromAxisAngle(this.up, Math.random() * 6);
      const r = 16 + Math.random() * 26;
      glaciers.push(new Matrix4().compose(v, this.q, new Vector3(r, r * (1.1 + Math.random() * 1.2), r)));
    }
    this.instanced(new ConeGeometry(1, 1, 5).translate(0, 0.5, 0), new MeshStandardMaterial({ color: 0xcbe4f9, roughness: 0.55, flatShading: true }), glaciers);

    const pines: Matrix4[] = [];
    for (const v of this.spots(180, 15, 50, 14)) {
      const h = 6 + Math.random() * 5;
      pines.push(new Matrix4().compose(v, this.q.identity(), new Vector3(2.3, h, 2.3)));
    }
    this.instanced(new ConeGeometry(1, 1, 6).translate(0, 0.5, 0), new MeshStandardMaterial({ color: 0x8db6d4, roughness: 0.85, flatShading: true }), pines);
    this.q.identity();
  }

  private buildJungle(): void {
    const trunks: Matrix4[] = [];
    const canopies: Matrix4[] = [];
    for (const v of this.spots(240, 14, 52, 14)) {
      const h = 7 + Math.random() * 7;
      trunks.push(new Matrix4().compose(v, this.q.identity(), new Vector3(1, h, 1)));
      canopies.push(new Matrix4().compose(new Vector3(v.x, h, v.z), this.q.identity(), new Vector3(3.4, 2.4, 3.4)));
    }
    this.instanced(new CylinderGeometry(0.22, 0.4, 1, 6).translate(0, 0.5, 0), new MeshStandardMaterial({ color: 0x4b3621, roughness: 1 }), trunks);
    this.instanced(new IcosahedronGeometry(1, 0), new MeshStandardMaterial({ color: 0x1e6b3d, roughness: 0.85, flatShading: true }), canopies);

    const ruins: Matrix4[] = [];
    for (const v of this.spots(90, 35, 140, 30)) {
      this.q.setFromAxisAngle(this.up, Math.random() * 3);
      const s = 6 + Math.random() * 12;
      ruins.push(new Matrix4().compose(v, this.q, new Vector3(s, s * (0.8 + Math.random()), s)));
    }
    this.instanced(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new MeshStandardMaterial({ color: 0x526356, roughness: 0.95 }), ruins);
    this.q.identity();
  }

  /** Animates pickups and keeps the shadow frustum on the player. */
  update(dt: number, focus: Vector3, taken: Set<number>, lap: number): void {
    this.spin += dt * 2.5;
    this.q.setFromAxisAngle(this.up, this.spin);
    for (let i = 0; i < this.bottleIndex.length; i++) {
      const b = this.bottleIndex[i];
      const gone = taken.has(lap * 1000 + i);
      this.m.compose(b.pos, this.q, gone ? this.zero : this.one);
      this.bottles[b.mesh].setMatrixAt(b.slot, this.m);
    }
    for (const mesh of this.bottles) mesh.instanceMatrix.needsUpdate = true;
    this.padTexture.offset.y -= dt * 1.5;
    this.sun.position.set(focus.x - 25, focus.y + 45, focus.z + 18);
    this.sun.target.position.copy(focus);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.bottles.forEach((b) => b.dispose());
    disposeObject(this.group);
  }
}
