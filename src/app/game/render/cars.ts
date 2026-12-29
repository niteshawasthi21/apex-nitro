/**
 * Car visuals. The S-class reuses the detailed "Vertex RS" model; the other three classes are
 * light lofted bodies that are cheap enough to fill a starting grid. All follow the CarRig
 * naming contract, so paint, brake lights, steering and wheel spin work the same way.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
} from 'three';
import { BodyStyle, CarCosmetics, defaultCosmetics } from '../../core/data';
import { CarRig } from '../../car3d/car-rig';
import { PartBin, gridGeometry } from '../../car3d/model/geometry-utils';
import { canvasTexture, MATERIAL_NAMES } from '../../car3d/model/materials';
import { buildSupercar } from '../../car3d/model/supercar.factory';

/** z, floorY, sideX, beltY, deckX, deckY */
type Station = [number, number, number, number, number, number];
/** z, baseX, baseY, roofX, roofY */
type CabinStation = [number, number, number, number, number];

interface Shape {
  body: Station[];
  cabin: CabinStation[];
  roof: [number, number]; // z range painted as roof
  wheel: number;
  wing: 'none' | 'lip' | 'gt';
}

const SHAPES: Record<Exclude<BodyStyle, 'vertex'>, Shape> = {
  hatch: {
    body: [
      [-1.95, 0.34, 0.86, 0.86, 0.7, 0.98],
      [-1.4, 0.2, 0.96, 0.84, 0.76, 0.98],
      [-0.4, 0.18, 0.93, 0.78, 0.8, 0.86],
      [0.8, 0.18, 0.93, 0.76, 0.76, 0.84],
      [1.7, 0.2, 0.92, 0.66, 0.66, 0.74],
      [2.1, 0.3, 0.78, 0.46, 0.55, 0.52],
    ],
    cabin: [
      [-1.85, 0.72, 0.95, 0.62, 1.05],
      [-1.45, 0.76, 0.94, 0.62, 1.42],
      [-0.1, 0.8, 0.82, 0.62, 1.46],
      [0.95, 0.74, 0.82, 0.7, 0.86],
    ],
    roof: [-1.45, -0.1],
    wheel: 0.36,
    wing: 'lip',
  },
  coupe: {
    body: [
      [-2.2, 0.34, 0.86, 0.72, 0.68, 0.88],
      [-1.5, 0.18, 1.0, 0.8, 0.78, 0.92],
      [-0.5, 0.16, 0.95, 0.72, 0.82, 0.8],
      [0.7, 0.16, 0.95, 0.68, 0.78, 0.78],
      [1.6, 0.17, 0.98, 0.66, 0.7, 0.7],
      [2.3, 0.26, 0.82, 0.42, 0.55, 0.48],
    ],
    cabin: [
      [-1.55, 0.66, 0.9, 0.55, 0.93],
      [-0.75, 0.78, 0.8, 0.6, 1.3],
      [0.0, 0.8, 0.77, 0.62, 1.31],
      [0.85, 0.72, 0.76, 0.66, 0.8],
    ],
    roof: [-0.75, 0],
    wheel: 0.36,
    wing: 'lip',
  },
  wedge: {
    body: [
      [-2.2, 0.3, 0.98, 0.72, 0.8, 0.9],
      [-1.4, 0.14, 1.06, 0.76, 0.82, 0.92],
      [-0.6, 0.13, 0.9, 0.6, 0.84, 0.82],
      [0.6, 0.13, 0.94, 0.58, 0.76, 0.68],
      [1.5, 0.13, 1.02, 0.6, 0.68, 0.62],
      [2.35, 0.14, 0.86, 0.25, 0.6, 0.28],
    ],
    cabin: [
      [-1.4, 0.6, 0.9, 0.45, 0.94],
      [-0.5, 0.74, 0.76, 0.52, 1.17],
      [0.15, 0.76, 0.7, 0.54, 1.15],
      [1.15, 0.68, 0.64, 0.6, 0.68],
    ],
    roof: [-0.5, 0.15],
    wheel: 0.37,
    wing: 'gt',
  },
};

let shared: ReturnType<typeof createShared> | undefined;

function createShared() {
  const glow = canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  const std = (name: string, p: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
    const m = new MeshStandardMaterial(p);
    m.name = name;
    return m;
  };
  return {
    glass: std('Glass', { color: 0x0a1420, roughness: 0.05, metalness: 0.7 }),
    black: std('MatteBlack', { color: 0x08090b, roughness: 0.6 }),
    rubber: std('Tire', { color: 0x121316, roughness: 0.92 }),
    alloy: std('Alloy', { color: 0xb8bec8, metalness: 1, roughness: 0.26 }),
    head: std(MATERIAL_NAMES.headlight, { color: 0xaab4c0, emissive: 0xdbe9ff, emissiveIntensity: 3 }),
    tailGlow: new SpriteMaterial({
      map: glow,
      color: 0xff1b2d,
      blending: AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.55,
    }),
    glowTexture: glow,
  };
}

export const glowTexture = () => (shared ??= createShared()).glowTexture;

function wheel(id: string, radius: number, width: number): Group {
  const m = (shared ??= createShared());
  const spin = new PartBin();
  const axle = <T extends { rotateZ(a: number): T }>(g: T) => g.rotateZ(Math.PI / 2);
  spin.add(m.rubber, axle(new CylinderGeometry(radius, radius, width, 28)));
  for (const side of [1, -1]) {
    const x = (side * width) / 2;
    spin.add(m.black, axle(new CylinderGeometry(radius * 0.7, radius * 0.7, 0.01, 24)).translate(x, 0, 0));
    spin.add(m.alloy, new TorusGeometry(radius * 0.68, 0.022, 8, 28).rotateY(Math.PI / 2).translate(x * 1.03, 0, 0));
    spin.add(m.alloy, axle(new CylinderGeometry(0.07, 0.07, 0.03, 12)).translate(x * 1.05, 0, 0));
    for (let i = 0; i < 5; i++) {
      spin.add(
        m.alloy,
        new BoxGeometry(0.02, radius * 0.62, 0.065)
          .translate(x * 1.03, radius * 0.34, 0)
          .rotateX((i / 5) * Math.PI * 2),
      );
    }
  }
  const group = new Group();
  group.name = `wheel_${id}`;
  group.add(spin.build(`spin_${id}`));
  return group;
}

function loftBody(style: Exclude<BodyStyle, 'vertex'>, paint: string): Group {
  const m = (shared ??= createShared());
  const shape = SHAPES[style];
  const paintMat = new MeshPhysicalMaterial({
    color: paint,
    metalness: 0.65,
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    side: DoubleSide,
  });
  paintMat.name = MATERIAL_NAMES.paint;
  const tail = new MeshStandardMaterial({ color: 0x3a0205, emissive: 0xff0a14, emissiveIntensity: 0.9 });
  tail.name = MATERIAL_NAMES.taillight;

  const bin = new PartBin();
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  // hull: six-point cross-section, one strip per face so the creases stay sharp
  const ring = ([z, floorY, sideX, beltY, deckX, deckY]: Station) => {
    const low = floorY + 0.16;
    return [
      v(0, floorY, z),
      v(sideX * 0.86, floorY, z),
      v(sideX, low, z),
      v(sideX * 0.98, beltY, z),
      v(deckX, deckY, z),
      v(0, deckY + 0.02, z),
    ];
  };
  const rings = shape.body.map(ring);
  for (let j = 0; j < 5; j++) {
    bin.add(j < 1 ? m.black : paintMat, gridGeometry(rings.map((r) => [r[j], r[j + 1]])), true);
  }
  // end caps as fans
  for (const [r, z] of [
    [rings[0], -1],
    [rings[rings.length - 1], 1],
  ] as const) {
    const centre = v(0, (r[0].y + r[5].y) / 2, r[0].z);
    for (let j = 0; j < 5; j++) {
      const strip = [
        [centre.clone(), centre.clone()],
        [r[j], r[j + 1]],
      ];
      bin.add(m.black, gridGeometry(z > 0 ? [strip[1], strip[0]] : strip), true);
    }
  }
  // greenhouse
  const [r0, r1] = shape.roof;
  for (let i = 0; i < shape.cabin.length - 1; i++) {
    const [za, bxa, bya, rxa, rya] = shape.cabin[i];
    const [zb, bxb, byb, rxb, ryb] = shape.cabin[i + 1];
    bin.add(m.glass, gridGeometry([
      [v(bxa, bya, za), v(rxa, rya, za)],
      [v(bxb, byb, zb), v(rxb, ryb, zb)],
    ]), true);
    const top = za >= r0 - 0.01 && zb <= r1 + 0.01 ? paintMat : m.glass;
    bin.add(top, gridGeometry([
      [v(rxa, rya, za), v(0, rya + 0.03, za)],
      [v(rxb, ryb, zb), v(0, ryb + 0.03, zb)],
    ]), true);
  }

  const rear = shape.body[0];
  const nose = shape.body[shape.body.length - 1];
  bin.add(tail, new BoxGeometry(0.42, 0.07, 0.04).translate(rear[4] * 0.72, rear[3] + 0.04, rear[0] - 0.02), true);
  bin.add(tail, new BoxGeometry(rear[4] * 1.1, 0.02, 0.03).translate(0, rear[3] + 0.04, rear[0] - 0.02));
  bin.add(m.head, new BoxGeometry(0.26, 0.05, 0.12).translate(nose[4] * 0.95, nose[3] + 0.03, nose[0] - 0.05), true);
  bin.add(m.black, new BoxGeometry(1.5, 0.05, 0.35).translate(0, nose[1] - 0.02, nose[0] - 0.08));
  bin.add(m.black, new BoxGeometry(1.4, 0.16, 0.3).translate(0, rear[1] + 0.02, rear[0] + 0.1));
  for (const x of [0.3, -0.3]) {
    bin.add(m.alloy, new CylinderGeometry(0.09, 0.09, 0.1, 16, 1, true).rotateX(Math.PI / 2).translate(x, 0.46, rear[0] - 0.02));
  }
  bin.add(paintMat, new BoxGeometry(0.2, 0.1, 0.12).translate(0.96, 0.92, 0.68), true);
  if (shape.wing === 'gt') {
    bin.add(m.black, new BoxGeometry(1.86, 0.045, 0.38).rotateX(-0.08).translate(0, 1.2, -2.04));
    bin.add(m.black, new BoxGeometry(0.05, 0.34, 0.14).translate(0.55, 1.03, -2.0), true);
    bin.add(paintMat, new BoxGeometry(0.04, 0.18, 0.44).translate(0.94, 1.2, -2.04), true);
  } else {
    bin.add(m.black, new BoxGeometry(1.3, 0.05, 0.24).rotateX(-0.2).translate(0, rear[5] + 0.04, rear[0] + 0.14));
  }
  // painted fenders that cover the top of each wheel, with a dark well behind it
  for (const z of [1.38, -1.32]) {
    const r = shape.wheel;
    const fender = new CylinderGeometry(r + 0.075, r + 0.075, 0.36, 20, 1, true, 0, Math.PI).rotateZ(Math.PI / 2);
    bin.add(paintMat, fender.translate(0.87, r, z), true);
    const lip = new TorusGeometry(r + 0.06, 0.03, 8, 20, Math.PI).rotateY(Math.PI / 2);
    bin.add(m.black, lip.translate(1.05, r, z), true);
    const face = new RingGeometry(r + 0.03, r + 0.075, 20, 1, 0, Math.PI).rotateY(Math.PI / 2);
    bin.add(paintMat, face.translate(1.045, r, z), true);
  }

  const car = new Group();
  car.add(bin.build('chassis'));
  for (const [id, x, z, width] of [
    ['FL', 0.88, 1.38, 0.28],
    ['FR', -0.88, 1.38, 0.28],
    ['RL', 0.87, -1.32, 0.33],
    ['RR', -0.87, -1.32, 0.33],
  ] as const) {
    const w = wheel(id, shape.wheel, width);
    w.position.set(x, shape.wheel, z);
    car.add(w);
  }
  return car;
}

const RIM_COLORS: Record<CarCosmetics['rims'], number> = {
  stock: 0xb8bec8,
  'matte-black': 0x1c1f24,
  gold: 0xeab308,
  cyan: 0x00e5ff,
  crimson: 0xef4444,
};

const GLOW_COLORS: Record<Exclude<CarCosmetics['underglow'], 'none'>, number> = {
  cyan: 0x00e5ff,
  purple: 0xa855f7,
  amber: 0xf59e0b,
  crimson: 0xff3d71,
  emerald: 0x10b981,
};

function applyCosmetics(rig: CarRig, body: BodyStyle, cosmetics: CarCosmetics): void {
  const m = (shared ??= createShared());
  const parent = rig.model.getObjectByName('chassis') ?? rig.model;
  const rearZ = body === 'vertex' ? -2.18 : SHAPES[body].body[0][0] + 0.08;
  const frontZ = body === 'vertex' ? 2.25 : SHAPES[body].body[SHAPES[body].body.length - 1][0];
  const deckY = body === 'vertex' ? 0.92 : SHAPES[body].body[0][5];

  // 1. Rim finish
  if (cosmetics.rims !== 'stock') {
    const rimMat = new MeshStandardMaterial({
      color: RIM_COLORS[cosmetics.rims],
      metalness: cosmetics.rims === 'matte-black' ? 0.4 : 0.9,
      roughness: cosmetics.rims === 'matte-black' ? 0.75 : 0.25,
    });
    for (const id of ['FL', 'FR', 'RL', 'RR']) {
      const w = rig.model.getObjectByName(`wheel_${id}`);
      w?.traverse((o) => {
        if (o instanceof Mesh && !Array.isArray(o.material) && o.material.name === 'Alloy') {
          o.material = rimMat;
        }
      });
    }
  }

  // 2. Custom spoiler
  if (cosmetics.spoiler !== 'stock') {
    const wing = new Group();
    const carbon = new MeshStandardMaterial({ color: 0x181b22, roughness: 0.35, metalness: 0.5 });
    const accent = new MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 0.6 });
    if (cosmetics.spoiler === 'lip') {
      const blade = new Mesh(new BoxGeometry(1.5, 0.06, 0.24), carbon);
      blade.position.set(0, deckY + 0.06, rearZ);
      wing.add(blade);
    } else if (cosmetics.spoiler === 'gt-wing' || cosmetics.spoiler === 'carbon') {
      const width = cosmetics.spoiler === 'carbon' ? 2.02 : 1.86;
      const blade = new Mesh(new BoxGeometry(width, 0.05, 0.38), carbon);
      blade.rotation.x = -0.1;
      blade.position.set(0, deckY + 0.36, rearZ - 0.08);
      wing.add(blade);
      for (const sx of [-0.55, 0.55]) {
        const strut = new Mesh(new BoxGeometry(0.05, 0.36, 0.14), carbon);
        strut.position.set(sx, deckY + 0.18, rearZ - 0.04);
        wing.add(strut);
      }
      if (cosmetics.spoiler === 'carbon') {
        for (const sx of [-width / 2, width / 2]) {
          const endplate = new Mesh(new BoxGeometry(0.04, 0.22, 0.44), accent);
          endplate.position.set(sx, deckY + 0.36, rearZ - 0.08);
          wing.add(endplate);
        }
      }
    }
    parent.add(wing);
  }

  // 3. Body Kit (front splitter, side skirts, rear diffuser)
  if (cosmetics.bodyKit !== 'stock') {
    const kitMat = new MeshStandardMaterial({ color: 0x151820, roughness: 0.45, metalness: 0.4 });
    const wide = cosmetics.bodyKit === 'pro' ? 0.12 : 0;
    const splitter = new Mesh(new BoxGeometry(1.85 + wide * 2, 0.05, 0.42), kitMat);
    splitter.position.set(0, 0.14, frontZ + 0.06);
    const diffuser = new Mesh(new BoxGeometry(1.75 + wide * 2, 0.12, 0.34), kitMat);
    diffuser.position.set(0, 0.16, rearZ - 0.08);
    parent.add(splitter, diffuser);
    for (const sx of [-1, 1]) {
      const skirt = new Mesh(new BoxGeometry(0.14 + wide, 0.08, 2.5), kitMat);
      skirt.position.set(sx * (0.98 + wide * 0.5), 0.15, 0);
      parent.add(skirt);
    }
  }

  // 4. Decals (hood/roof stripes or side flash)
  if (cosmetics.decal !== 'none') {
    const decalMat = new MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.25, metalness: 0.2 });
    const yTop = body === 'vertex' ? 1.15 : deckY + 0.04;
    if (cosmetics.decal === 'single-stripe') {
      const s = new Mesh(new BoxGeometry(0.24, 0.02, 2.6), decalMat);
      s.position.set(0, yTop, 0.1);
      parent.add(s);
    } else if (cosmetics.decal === 'dual-stripe') {
      for (const sx of [-0.18, 0.18]) {
        const s = new Mesh(new BoxGeometry(0.12, 0.02, 2.6), decalMat);
        s.position.set(sx, yTop, 0.1);
        parent.add(s);
      }
    } else if (cosmetics.decal === 'side-flash') {
      for (const sx of [-1, 1]) {
        const s = new Mesh(new BoxGeometry(0.02, 0.14, 2.2), decalMat);
        s.position.set(sx * 0.99, 0.48, 0);
        parent.add(s);
      }
    }
  }

  // 5. Neon Underglow
  if (cosmetics.underglow !== 'none') {
    const glowMat = new MeshBasicMaterial({
      map: m.glowTexture,
      color: GLOW_COLORS[cosmetics.underglow],
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const under = new Mesh(new PlaneGeometry(3.4, 5.4), glowMat);
    under.rotation.x = -Math.PI / 2;
    under.position.y = 0.04;
    rig.root.add(under);
  }
}

export function buildCar(body: BodyStyle, paint: string, detail = 1, cosmetics: CarCosmetics = defaultCosmetics()): CarRig {
  const model = body === 'vertex' ? buildSupercar({ paint, detail }) : loftBody(body, paint);
  const rig = new CarRig(model);
  rig.root.rotation.order = 'YXZ';
  applyCosmetics(rig, body, cosmetics);
  const m = (shared ??= createShared());
  const rearZ = body === 'vertex' ? -2.34 : SHAPES[body].body[0][0] - 0.1;
  const y = body === 'vertex' ? 0.7 : SHAPES[body].body[0][3] + 0.04;
  for (const x of [0.6, -0.6]) {
    const sprite = new Sprite(m.tailGlow);
    sprite.position.set(x, y, rearZ);
    sprite.scale.set(0.7, 0.35, 1);
    rig.root.add(sprite);
  }
  return rig;
}
