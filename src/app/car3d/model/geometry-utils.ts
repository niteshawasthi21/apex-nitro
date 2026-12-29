import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  Material,
  Mesh,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Monotone cubic (PCHIP) interpolation: smooth, and never overshoots the key values. */
export function monotone(xs: number[], ys: number[]): (x: number) => number {
  const n = xs.length;
  const d = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]));
  const m = ys.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  });
  return (x) => {
    const v = Math.min(xs[n - 1], Math.max(xs[0], x));
    let i = 0;
    while (i < n - 2 && v > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (v - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}

/** Indexed grid surface. Front faces point along d/dv x d/du (v = columns, u = rows). */
export function gridGeometry(rows: Vector3[][]): BufferGeometry {
  const cols = rows[0].length;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  rows.forEach((row) => row.forEach((p) => {
    pos.push(p.x, p.y, p.z);
    uv.push(p.z, p.x + p.y); // world-scale UVs, good enough for tiling textures
  }));
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = a + 1;
      const c = a + cols;
      index.push(a, b, c, c, b, c + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // Keep the centre seam of the two mirrored halves invisible.
  const normal = g.getAttribute('normal') as BufferAttribute;
  const v = new Vector3();
  for (let i = 0; i < normal.count; i++) {
    if (Math.abs(pos[i * 3]) > 1e-4) continue;
    v.fromBufferAttribute(normal, i).setX(0).normalize();
    normal.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** Mirrored copy across the YZ plane with corrected triangle winding. */
export function mirrorX(source: BufferGeometry): BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source.clone();
  for (const name of Object.keys(g.attributes)) {
    const attr = g.getAttribute(name) as BufferAttribute;
    const data = attr.array;
    const size = attr.itemSize;
    for (let tri = 0; tri < attr.count; tri += 3) {
      for (let k = 0; k < size; k++) {
        const i1 = (tri + 1) * size + k;
        const i2 = (tri + 2) * size + k;
        const t = data[i1];
        data[i1] = data[i2];
        data[i2] = t;
      }
    }
    if (name === 'position' || name === 'normal') {
      for (let i = 0; i < attr.count; i++) attr.setX(i, -attr.getX(i));
    }
  }
  return g;
}

export function tube(points: Vector3[], radius: number, radial = 6): BufferGeometry {
  const curve = new CatmullRomCurve3(points, false, 'centripetal');
  return new TubeGeometry(curve, Math.max(8, points.length * 4), radius, radial, false);
}

/** Collects parts per material and merges them, so one material costs one draw call. */
export class PartBin {
  private readonly parts = new Map<Material, BufferGeometry[]>();

  add(material: Material, geometry: BufferGeometry, mirrored = false): void {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    let list = this.parts.get(material);
    if (!list) this.parts.set(material, (list = []));
    list.push(g);
    if (mirrored) list.push(mirrorX(g));
  }

  build(name: string, shadows = true): Group {
    const group = new Group();
    group.name = name;
    for (const [material, list] of this.parts) {
      const soup = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      // weld identical vertices (creases survive: their normals differ)
      const merged = mergeVertices(soup);
      soup.dispose();
      const mesh = new Mesh(merged, material);
      mesh.name = `${name}_${material.name}`;
      mesh.castShadow = shadows && !material.transparent;
      mesh.receiveShadow = shadows;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}
