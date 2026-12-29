import { BufferGeometry, Float32BufferAttribute, ShapeUtils, Vector2, Vector3 } from 'three';
import { gridGeometry, monotone, PartBin, tube } from './geometry-utils';
import { CarMaterials } from './materials';
import { DIMENSIONS } from './dimensions';

/*
 * The body is a loft: cross-sections keyed along the car's length (+Z = forward).
 * Edit the STATIONS table to restyle the car; wheel arches, door lines, lamps and
 * vents are all projected onto the resulting surface and follow automatically.
 */

// z, floorY, sillY, sillX, waistX, waistY, shoulderX, shoulderY, crestX, crestY, hoodX, hoodY, centreY
const STATIONS: number[][] = [
  [-2.25, 0.3, 0.32, 0.86, 0.93, 0.56, 0.92, 0.8, 0.74, 0.84, 0.46, 0.81, 0.81],
  [-1.85, 0.17, 0.19, 0.95, 1.01, 0.58, 0.99, 0.88, 0.78, 0.9, 0.48, 0.86, 0.86],
  [-1.32, 0.12, 0.14, 0.98, 1.04, 0.6, 1.01, 0.91, 0.8, 0.93, 0.5, 0.9, 0.91],
  [-0.95, 0.11, 0.14, 0.94, 0.99, 0.54, 1.0, 0.87, 0.82, 0.9, 0.55, 0.87, 0.9],
  [-0.65, 0.11, 0.14, 0.91, 0.92, 0.48, 0.99, 0.8, 0.82, 0.83, 0.62, 0.62, 0.55],
  [-0.1, 0.11, 0.14, 0.9, 0.88, 0.45, 0.95, 0.74, 0.82, 0.77, 0.66, 0.54, 0.46],
  [0.55, 0.11, 0.14, 0.91, 0.91, 0.46, 0.94, 0.73, 0.8, 0.76, 0.66, 0.6, 0.55],
  [0.9, 0.11, 0.14, 0.92, 0.95, 0.49, 0.95, 0.76, 0.78, 0.79, 0.55, 0.73, 0.75],
  [1.38, 0.11, 0.14, 0.95, 1.01, 0.55, 0.98, 0.83, 0.76, 0.84, 0.47, 0.67, 0.67],
  [1.75, 0.11, 0.14, 0.93, 1.0, 0.46, 0.97, 0.72, 0.76, 0.73, 0.44, 0.57, 0.58],
  [2.1, 0.12, 0.15, 0.86, 0.95, 0.32, 0.9, 0.5, 0.72, 0.51, 0.4, 0.45, 0.455],
  [2.32, 0.14, 0.16, 0.7, 0.8, 0.25, 0.74, 0.32, 0.6, 0.34, 0.34, 0.34, 0.345],
];
const zs = STATIONS.map((s) => s[0]);
const curves = STATIONS[0].slice(1).map((_, i) => monotone(zs, STATIONS.map((s) => s[i + 1])));

const Z_MIN = zs[0];
const Z_MAX = zs[zs.length - 1];
/** Profile points (s = 0..9) between which the surface stays smooth; other joints are hard creases. */
const CHAINS: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 6], [6, 8], [8, 9]];

function archHeight(z: number): number {
  for (const a of DIMENSIONS.arches) {
    const d = z - a.z;
    if (Math.abs(d) <= a.radius) return a.y + Math.sqrt(a.radius * a.radius - d * d);
  }
  return 0;
}

/** The ten profile points of the right half cross-section at position z. */
function section(z: number): Vector2[] {
  const [floorY, sillY, sillX, waistX, waistY, shX, shY, crX, crY, hoodX, hoodY, centreY] =
    curves.map((c) => c(z));
  const arch = archHeight(z);
  const low = Math.max(sillY, arch);
  // side intake: a scoop pressed into the flank ahead of the rear wheel
  const scoop = Math.max(0, 1 - Math.abs(z + 0.62) / 0.42);
  return [
    new Vector2(0, floorY),
    new Vector2(0.56, floorY),
    new Vector2(0.56, low),
    new Vector2(sillX, low),
    new Vector2(sillX + 0.035, Math.max(sillY + 0.11, arch + 0.012)),
    new Vector2(waistX - scoop * 0.13, Math.max(waistY, arch + 0.028)),
    new Vector2(shX, Math.max(shY, arch + 0.055)),
    new Vector2(crX, Math.max(crY, arch + 0.075)),
    new Vector2(hoodX, hoodY),
    new Vector2(0, centreY),
  ];
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return (
    p1 +
    0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
  );
}

function sample(points: Vector2[], s: number): Vector2 {
  const chain = CHAINS.find(([, end]) => s <= end) ?? CHAINS[CHAINS.length - 1];
  const [a, b] = chain;
  const i = Math.min(b - 1, Math.max(a, Math.floor(s)));
  const t = s - i;
  const p = (k: number) => points[Math.min(b, Math.max(a, k))];
  return new Vector2(
    catmull(p(i - 1).x, p(i).x, p(i + 1).x, p(i + 2).x, t),
    catmull(p(i - 1).y, p(i).y, p(i + 1).y, p(i + 2).y, t),
  );
}

/** Point on the right half of the body, optionally lifted `offset` metres off the surface. */
export function surface(z: number, s: number, offset = 0): Vector3 {
  const q = sample(section(z), s);
  const p = new Vector3(q.x, q.y, z);
  if (!offset) return p;
  const sec = section(z);
  const s0 = Math.max(0, s - 0.04);
  const s1 = Math.min(9, s + 0.04);
  const a = sample(sec, s0);
  const b = sample(sec, s1);
  const ds = new Vector3(b.x - a.x, b.y - a.y, 0);
  const z0 = Math.max(Z_MIN, z - 0.015);
  const z1 = Math.min(Z_MAX, z + 0.015);
  const c = sample(section(z0), s);
  const d = sample(section(z1), s);
  const dz = new Vector3(d.x - c.x, d.y - c.y, z1 - z0);
  return p.addScaledVector(ds.cross(dz).normalize(), offset);
}

type ZS = [z: number, s: number];

/** A four-cornered decal that hugs the body. Corners: rear-low, rear-high, front-high, front-low. */
function patch(c: [ZS, ZS, ZS, ZS], offset: number, nu = 16, nv = 10): BufferGeometry {
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const rows: Vector3[][] = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const row: Vector3[] = [];
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const z = lerp(lerp(c[0][0], c[3][0], u), lerp(c[1][0], c[2][0], u), v);
      const s = lerp(lerp(c[0][1], c[3][1], u), lerp(c[1][1], c[2][1], u), v);
      row.push(surface(z, s, offset));
    }
    rows.push(row);
  }
  const g = gridGeometry(rows);
  // Make sure the decal faces outwards whichever way its corners were listed.
  const normal = g.getAttribute('normal');
  const mid = Math.floor(normal.count / 2);
  const out = surface(rows[nu >> 1][nv >> 1].z, (c[0][1] + c[2][1]) / 2, 0.05)
    .sub(surface(rows[nu >> 1][nv >> 1].z, (c[0][1] + c[2][1]) / 2, 0.001));
  if (out.dot(new Vector3().fromBufferAttribute(normal, mid)) < 0) {
    const index = g.index!.array;
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    g.computeVertexNormals();
  }
  return g;
}

/** A line along the surface, used for shut lines, LED blades and trim. */
function line(path: ZS[], radius: number, offset = 0.002): BufferGeometry {
  const points: Vector3[] = [];
  for (let k = 0; k < path.length - 1; k++) {
    for (let i = k ? 1 : 0; i <= 8; i++) {
      const t = i / 8;
      points.push(surface(
        path[k][0] + (path[k + 1][0] - path[k][0]) * t,
        path[k][1] + (path[k + 1][1] - path[k][1]) * t,
        offset,
      ));
    }
  }
  return tube(points, radius);
}

/** Flat closing face for the nose and the tail. */
function endCap(z: number, facing: 1 | -1): BufferGeometry {
  const sec = section(z);
  const right: Vector2[] = [];
  for (let s = 0; s <= 9.001; s += 0.25) {
    const p = sample(sec, s);
    const last = right[right.length - 1];
    if (!last || last.distanceTo(p) > 1e-3) right.push(p);
  }
  const outline = [
    ...right,
    ...right.slice(1, -1).reverse().map((p) => new Vector2(-p.x, p.y)),
  ];
  const faces = ShapeUtils.triangulateShape(outline, []);
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  for (const f of faces) {
    const [a, b, c] = f.map((i) => outline[i]);
    const ccw = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
    for (const p of (ccw === (facing === 1) ? [a, b, c] : [a, c, b])) {
      pos.push(p.x, p.y, z);
      nrm.push(0, 0, facing);
      uv.push(p.x, p.y);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return g;
}

export function buildShell(bin: PartBin, m: CarMaterials, detail: number): void {
  // --- lofted shell -------------------------------------------------------
  const zList: number[] = [];
  const steps = Math.round(170 * detail);
  for (let i = 0; i <= steps; i++) zList.push(Z_MIN + ((Z_MAX - Z_MIN) * i) / steps);
  // extra rings exactly at the arch edges keep the openings crisp
  for (const a of DIMENSIONS.arches) {
    for (const e of [-a.radius - 0.002, -a.radius + 0.002, a.radius - 0.002, a.radius + 0.002]) {
      zList.push(a.z + e);
    }
  }
  zList.sort((a, b) => a - b);
  const sections = zList.map(section);

  for (const [a, b] of CHAINS) {
    const perSegment = b - a > 1 ? Math.max(3, Math.round(6 * detail)) : 2;
    const count = (b - a) * perSegment;
    const rows = zList.map((z, i) =>
      Array.from({ length: count + 1 }, (_, j) => {
        const q = sample(sections[i], a + j / perSegment);
        return new Vector3(q.x, q.y, z);
      }),
    );
    // underside and wheel wells are matte; the cockpit floor is interior trim
    if (b <= 3) {
      bin.add(m.black, gridGeometry(rows), true);
    } else if (a === 8) {
      const from = zList.findIndex((z) => z > -0.72);
      const to = zList.findIndex((z) => z > 0.66);
      bin.add(m.paint, gridGeometry(rows.slice(0, from + 1)), true);
      bin.add(m.interior, gridGeometry(rows.slice(from, to + 1)), true);
      bin.add(m.paint, gridGeometry(rows.slice(to)), true);
    } else {
      bin.add(m.paint, gridGeometry(rows), true);
    }
  }
  bin.add(m.black, endCap(Z_MAX, 1));
  bin.add(m.black, endCap(Z_MIN, -1));

  // --- headlights: dark lens with three LED blades -------------------------
  bin.add(m.lens, patch([[1.66, 6.15], [1.72, 7.0], [2.17, 7.5], [2.2, 6.3]], 0.004), true);
  bin.add(m.headlight, line([[1.7, 6.22], [1.98, 6.35], [2.18, 6.45]], 0.012, 0.008), true);
  bin.add(m.headlight, line([[1.76, 6.92], [1.88, 6.55], [1.98, 6.35]], 0.009, 0.008), true);
  bin.add(m.headlight, line([[1.95, 7.12], [2.06, 6.75], [2.14, 6.5]], 0.009, 0.008), true);

  // --- doors, handles, bonnet and engine lid shut lines --------------------
  bin.add(m.black, line([[0.74, 6.0], [0.68, 5.0], [0.62, 4.0], [0.5, 3.6], [-0.34, 3.6], [-0.48, 4.3], [-0.52, 5.2], [-0.62, 6.0], [-0.6, 6.7]], 0.0045), true);
  bin.add(m.black, patch([[-0.42, 5.42], [-0.42, 5.72], [-0.17, 5.72], [-0.17, 5.42]], 0.003, 6, 4), true);
  bin.add(m.chrome, line([[-0.39, 5.57], [-0.2, 5.57]], 0.011, 0.012), true);
  bin.add(m.black, line([[0.98, 8.0], [1.4, 8.02], [2.12, 8.05]], 0.004), true);
  bin.add(m.black, line([[0.98, 8.0], [0.98, 9.0]], 0.004), true);
  bin.add(m.black, line([[2.12, 8.05], [2.14, 9.0]], 0.004), true);

  // --- bonnet vents ---------------------------------------------------------
  bin.add(m.carbon, patch([[1.3, 8.2], [1.34, 8.62], [1.72, 8.5], [1.82, 8.18]], 0.004), true);
  for (let i = 0; i < 3; i++) {
    const z = 1.39 + i * 0.11;
    bin.add(m.black, line([[z, 8.22], [z + 0.03, 8.56 - i * 0.03]], 0.008, 0.008), true);
  }

  // --- side intake behind the door ------------------------------------------
  bin.add(m.black, patch([[-0.9, 4.45], [-0.93, 5.8], [-0.52, 5.35], [-0.3, 4.45]], 0.004), true);
  bin.add(m.carbon, line([[-0.3, 4.45], [-0.52, 5.35], [-0.93, 5.82]], 0.018, 0.006), true);
  bin.add(m.carbon, line([[-0.88, 4.95], [-0.45, 4.85]], 0.012, 0.01), true);

  // --- front intakes and sill trim ------------------------------------------
  bin.add(m.black, patch([[1.9, 3.7], [1.95, 5.05], [2.24, 4.75], [2.26, 3.7]], 0.004), true);
  bin.add(m.carbon, line([[1.93, 4.35], [2.26, 4.2]], 0.012, 0.012), true);
  bin.add(m.carbon, patch([[-0.9, 3.05], [-0.9, 3.75], [0.93, 3.75], [0.93, 3.05]], 0.006, 30, 6), true);

  // --- deck vents over the engine -------------------------------------------
  bin.add(m.black, patch([[-2.0, 8.12], [-2.0, 8.75], [-1.45, 8.75], [-1.45, 8.12]], 0.004), true);
  for (let z = -1.95; z < -1.46; z += 0.1) {
    bin.add(m.carbon, line([[z, 8.12], [z + 0.02, 8.76]], 0.012, 0.012), true);
  }

  // --- wheel arch lips -------------------------------------------------------
  for (const a of DIMENSIONS.arches) {
    const pts: Vector3[] = [];
    for (let i = 0; i <= 28; i++) {
      const z = a.z + a.radius * 0.999 * Math.cos((Math.PI * i) / 28);
      pts.push(surface(z, 3, 0));
    }
    bin.add(m.carbon, tube(pts, 0.018, 8), true);
  }
}
