import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { gridGeometry, monotone, PartBin, tube } from './geometry-utils';
import { CarMaterials } from './materials';

// ---------------------------------------------------------------- greenhouse
// z, baseX, baseY, upperX, upperY, edgeX, edgeY, centreY
const CABIN: number[][] = [
  [-1.5, 0.52, 0.89, 0.44, 0.91, 0.3, 0.915, 0.92],
  [-0.9, 0.72, 0.82, 0.57, 1.01, 0.42, 1.06, 1.085],
  [-0.4, 0.78, 0.74, 0.65, 1.07, 0.49, 1.15, 1.185],
  [0.1, 0.78, 0.72, 0.66, 1.05, 0.5, 1.13, 1.165],
  [0.55, 0.76, 0.73, 0.66, 0.91, 0.5, 0.95, 0.975],
  [1.02, 0.68, 0.74, 0.58, 0.755, 0.44, 0.76, 0.765],
];
const cabinZ = CABIN.map((s) => s[0]);
const cabinCurves = CABIN[0].slice(1).map((_, i) => monotone(cabinZ, CABIN.map((s) => s[i + 1])));

/** s = 0 belt line, 1 upper side, 2 roof edge, 3 centre line. */
function cabinPoint(z: number, s: number): Vector3 {
  const [bx, by, ux, uy, ex, ey, cy] = cabinCurves.map((c) => c(z));
  const pts = [new Vector2(bx, by), new Vector2(ux, uy), new Vector2(ex, ey), new Vector2(0, cy)];
  const i = Math.min(2, Math.floor(s));
  const t = s - i;
  const p = (k: number) => pts[Math.min(3, Math.max(0, k))];
  const mix = (a: number, b: number, c: number, d: number) =>
    b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  return new Vector3(
    mix(p(i - 1).x, p(i).x, p(i + 1).x, p(i + 2).x),
    mix(p(i - 1).y, p(i).y, p(i + 1).y, p(i + 2).y),
    z,
  );
}

function cabinPanel(z0: number, z1: number, s0: number, s1: number, lift = 0): BufferGeometry {
  const nu = Math.max(2, Math.ceil((z1 - z0) / 0.06));
  const nv = Math.max(2, Math.ceil((s1 - s0) * 8));
  return gridGeometry(
    Array.from({ length: nu + 1 }, (_, i) =>
      Array.from({ length: nv + 1 }, (_, j) => {
        const p = cabinPoint(z0 + ((z1 - z0) * i) / nu, s0 + ((s1 - s0) * j) / nv);
        p.y += lift;
        return p;
      }),
    ),
  );
}

export function buildCabin(bin: PartBin, m: CarMaterials): void {
  const along = (z0: number, z1: number, s: number, r: number) =>
    tube(Array.from({ length: 16 }, (_, i) => cabinPoint(z0 + ((z1 - z0) * i) / 15, s)), r);

  // glass: windscreen, side windows, engine window
  bin.add(m.glass, cabinPanel(0.14, 1.02, 1.72, 3), true);
  bin.add(m.glass, cabinPanel(-0.78, 1.02, 0.1, 1.72), true);
  bin.add(m.glass, cabinPanel(-1.5, -0.62, 2, 3), true);
  // painted roof and rear buttresses
  bin.add(m.paint, cabinPanel(-0.62, 0.14, 2, 3), true);
  bin.add(m.paint, cabinPanel(-0.78, 0.14, 1.72, 2), true);
  bin.add(m.paint, cabinPanel(-1.5, -0.78, 0, 2), true);
  // belt trim, pillars and seals
  bin.add(m.black, cabinPanel(-0.78, 1.02, 0, 0.1), true);
  bin.add(m.black, along(-0.78, 1.02, 1.72, 0.022), true);
  bin.add(m.black, along(0.14, 1.02, 1.9, 0.01), true);
  bin.add(m.black, along(-0.78, 0.5, 0.1, 0.008), true);
  bin.add(m.black, tube([0, 0.6, 1.2, 1.72].map((s) => cabinPoint(-0.78, 1.72 - s)), 0.02), true);
  bin.add(m.black, tube([2, 2.5, 3].map((s) => cabinPoint(0.14, s)), 0.008), true);
  // louvres over the engine window
  for (let z = -1.36; z < -0.7; z += 0.16) bin.add(m.carbon, cabinPanel(z, z + 0.07, 2.05, 3, 0.012), true);
  // wipers
  bin.add(m.black, tube([new Vector3(0.45, 0.775, 0.98), new Vector3(0.05, 0.845, 0.83)], 0.009));
  bin.add(m.black, tube([new Vector3(-0.08, 0.775, 1.01), new Vector3(-0.52, 0.83, 0.86)], 0.009));

  // ------------------------------------------------------------ interior
  for (const x of [0.33, -0.33]) {
    bin.add(m.interior, new RoundedBoxGeometry(0.42, 0.12, 0.46, 3, 0.05).translate(x, 0.54, -0.2));
    bin.add(m.interior, new RoundedBoxGeometry(0.44, 0.52, 0.13, 3, 0.05).rotateX(-0.28).translate(x, 0.76, -0.48));
    bin.add(m.accent, new RoundedBoxGeometry(0.2, 0.4, 0.05, 2, 0.02).rotateX(-0.28).translate(x, 0.76, -0.405));
    bin.add(m.interior, new RoundedBoxGeometry(0.22, 0.13, 0.11, 3, 0.04).rotateX(-0.28).translate(x, 1.0, -0.56));
  }
  bin.add(m.interior, new RoundedBoxGeometry(1.34, 0.14, 0.3, 3, 0.06).translate(0, 0.68, 0.62));
  bin.add(m.interior, new RoundedBoxGeometry(0.2, 0.16, 0.9, 3, 0.05).translate(0, 0.54, 0.1));
  bin.add(m.black, new TorusGeometry(0.15, 0.022, 10, 36).rotateX(-0.3).translate(0.33, 0.76, 0.38));
  bin.add(m.chrome, new BoxGeometry(0.28, 0.025, 0.02).rotateX(-0.3).translate(0.33, 0.76, 0.38));
}

// ------------------------------------------------------------------ aero kit
/** Extrudes an X/Z plan outline (right half, listed centre-to-centre) into a plate. */
function plate(half: [number, number][], y: number, thickness: number): BufferGeometry {
  const all = [...half, ...half.slice().reverse().map(([x, z]): [number, number] => [-x, z])];
  const shape = new Shape(all.map(([x, z]) => new Vector2(x, z)));
  return new ExtrudeGeometry(shape, { depth: thickness, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 2 })
    .rotateX(Math.PI / 2)
    .translate(0, y + thickness, 0);
}

export function buildDetails(bin: PartBin, m: CarMaterials): void {
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

  // ---- front bumper: splitter, grille blades, canards
  bin.add(m.carbon, plate([[0, 2.42], [0.55, 2.4], [0.9, 2.24], [0.98, 1.92], [0.8, 1.9], [0, 2.1]], 0.095, 0.022));
  for (const y of [0.2, 0.255]) {
    bin.add(m.carbon, new BoxGeometry(1.2, 0.012, 0.04).translate(0, y, 2.325));
  }
  bin.add(m.paint, tube([v(-0.2, 0.33, 2.33), v(0, 0.3, 2.345), v(0.2, 0.33, 2.33)], 0.016));
  bin.add(m.carbon, new BoxGeometry(0.035, 0.14, 0.07).translate(0.36, 0.235, 2.325), true);
  bin.add(m.carbon, new BoxGeometry(0.2, 0.012, 0.22).rotateZ(-0.25).rotateY(0.55).translate(0.9, 0.3, 2.12), true);

  // ---- side skirts
  bin.add(m.carbon, new RoundedBoxGeometry(0.1, 0.045, 1.75, 2, 0.015).translate(0.93, 0.125, 0.03), true);

  // ---- rear bumper: light bar, tail lamps, mesh, diffuser, plate recess
  bin.add(m.taillight, tube([v(0.88, 0.7, -2.262), v(0.6, 0.745, -2.264), v(0.32, 0.72, -2.266)], 0.017), true);
  bin.add(m.taillight, tube([v(0.84, 0.645, -2.262), v(0.66, 0.665, -2.264), v(0.55, 0.7, -2.266)], 0.01), true);
  bin.add(m.taillight, new BoxGeometry(0.6, 0.012, 0.012).translate(0, 0.72, -2.262));
  for (let y = 0.4; y < 0.63; y += 0.045) {
    bin.add(m.carbon, new BoxGeometry(1.7, 0.01, 0.015).translate(0, y, -2.258));
  }
  bin.add(m.carbon, plate([[0, -1.85], [0.82, -1.85], [0.9, -2.34], [0, -2.34]], 0.27, 0.025));
  for (const x of [0.2, 0.5, 0.8]) {
    bin.add(m.carbon, new BoxGeometry(0.018, 0.15, 0.42).rotateX(0.22).translate(x, 0.235, -2.1), true);
  }
  bin.add(m.black, new RoundedBoxGeometry(0.46, 0.13, 0.04, 2, 0.015).translate(0, 0.42, -2.265));

  // ---- exhaust: twin titanium outlets with heat-tinted inner liners
  for (const x of [0.17, -0.17]) {
    const pipe = (r: number, len: number, open = true) =>
      new CylinderGeometry(r, r, len, 28, 1, open).rotateX(Math.PI / 2);
    bin.add(m.exhaust, pipe(0.095, 0.2).translate(x, 0.56, -2.29));
    bin.add(m.exhaust, new TorusGeometry(0.095, 0.012, 10, 32).translate(x, 0.56, -2.39));
    bin.add(m.black, pipe(0.078, 0.18).translate(x, 0.56, -2.29));
    bin.add(m.black, pipe(0.078, 0.01, false).translate(x, 0.56, -2.21));
  }

  // ---- rear wing: aerofoil, end plates and swan-neck stands
  const foil = new Shape()
    .moveTo(-0.17, 0.02)
    .bezierCurveTo(-0.08, 0.035, 0.1, 0.045, 0.15, 0.012)
    .bezierCurveTo(0.17, -0.012, 0.12, -0.022, 0.06, -0.022)
    .lineTo(-0.17, 0.02);
  // shape x = car z, extruded along car x
  const wing = new ExtrudeGeometry(foil, { depth: 1.78, bevelEnabled: false, curveSegments: 16 })
    .rotateY(-Math.PI / 2)
    .translate(0.89, 1.085, -2.05);
  bin.add(m.carbon, wing);
  bin.add(m.paint, new RoundedBoxGeometry(0.025, 0.14, 0.4, 2, 0.008).translate(0.9, 1.075, -2.05), true);
  bin.add(m.black, tube([v(0.45, 0.83, -1.82), v(0.45, 1.02, -1.9), v(0.45, 1.125, -2.01), v(0.45, 1.09, -2.07)], 0.022, 8), true);

  // ---- side mirrors
  bin.add(m.carbon, tube([v(0.8, 0.76, 0.72), v(0.94, 0.85, 0.69), v(1.03, 0.875, 0.66)], 0.022, 8), true);
  bin.add(m.paint, new SphereGeometry(1, 28, 20).scale(0.13, 0.062, 0.085).translate(1.09, 0.89, 0.66), true);
  bin.add(m.chrome, new SphereGeometry(1, 24, 16).scale(0.11, 0.046, 0.012).translate(1.09, 0.89, 0.585), true);
  bin.add(m.headlight, tube([v(1.01, 0.885, 0.73), v(1.1, 0.89, 0.744), v(1.19, 0.885, 0.695)], 0.006), true);

  // ---- shark fin
  const fin = new Shape([new Vector2(-0.3, 0), new Vector2(0.14, 0), new Vector2(-0.22, 0.075)]);
  bin.add(m.carbon, new ExtrudeGeometry(fin, { depth: 0.016, bevelEnabled: false })
    .rotateY(-Math.PI / 2).translate(0.008, 1.165, -0.45));
}
