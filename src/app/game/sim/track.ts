/**
 * The track as data: a closed centre line sampled every few metres. The simulation works in
 * track space (distance `s` along the line, lateral offset `d`, positive = driver's right);
 * the renderer converts to world space with `pointAt`.
 */
import { TerraceKind, TrackDef } from '../../core/data';

export const HALF_WIDTH = 9;
const STEP = 2;

export interface Sample {
  x: number;
  y: number;
  z: number;
  /** Unit tangent on the ground plane. */
  tx: number;
  tz: number;
  /** Signed curvature, positive = road turns right. */
  k: number;
  /** Cross slope: height drops by `bank` metres per metre to the right. */
  bank: number;
  /** dy/ds */
  slope: number;
}

export interface Shortcut {
  from: number;
  to: number;
  side: 1 | -1;
  offset: number;
  half: number;
}
export interface Ramp {
  s: number;
  d: number;
  half: number;
  len: number;
  height: number;
  kind: 'flat' | 'barrel';
}
export interface Pad {
  s: number;
  d: number;
}
export interface Bottle {
  s: number;
  d: number;
  kind: 'blue' | 'yellow';
}

export interface Corridor {
  min: number;
  max: number;
}

export interface TerraceSegment {
  from: number;
  to: number;
  elevation: number;
  kind: TerraceKind;
}

export interface Gap {
  id: number;
  from: number;
  to: number;
  rampS: number;
  landS: number;
  fromElevation: number;
  toElevation: number;
  respawnS: number;
}

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export class Track {
  readonly length: number;
  readonly count: number;
  private readonly samples: Sample[];
  private readonly spacing: number;
  readonly shortcut: Shortcut;
  readonly ramps: Ramp[] = [];
  readonly pads: Pad[] = [];
  readonly bottles: Bottle[] = [];
  readonly checkpoints: number[];
  readonly terraces: TerraceSegment[] = [];
  readonly gaps: Gap[] = [];

  constructor(readonly def: TrackDef) {
    // 1. dense polar loop (a radius that stays positive can never cross itself)
    const N = 4000;
    const raw: [number, number, number][] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const r = def.radius * def.shape.reduce((acc, [h, amp, ph]) => acc + amp * Math.sin(h * a + ph), 1);
      const y = def.hills.reduce((acc, [h, amp, ph]) => acc + amp * Math.sin(h * a + ph), 0);
      raw.push([Math.sin(a) * r, y, Math.cos(a) * r]);
    }
    const lowest = Math.min(...raw.map((p) => p[1]));
    raw.forEach((p) => (p[1] += 2 - lowest));

    // 2. resample by arc length
    const cum = [0];
    for (let i = 1; i <= N; i++) {
      const a = raw[i - 1];
      const b = raw[i % N];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2]));
    }
    this.length = cum[N];
    this.count = Math.round(this.length / STEP);
    this.spacing = this.length / this.count;
    const pts: [number, number, number][] = [];
    for (let i = 0, j = 0; i < this.count; i++) {
      const s = i * this.spacing;
      while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / (cum[j + 1] - cum[j]);
      const a = raw[j];
      const b = raw[(j + 1) % N];
      pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }

    const at = (i: number) => pts[(i + this.count) % this.count];
    this.samples = pts.map((p, i) => {
      const prev = at(i - 1);
      const next = at(i + 1);
      const tx = next[0] - prev[0];
      const tz = next[2] - prev[2];
      const len = Math.hypot(tx, tz);
      return {
        x: p[0],
        y: p[1],
        z: p[2],
        tx: tx / len,
        tz: tz / len,
        k: 0,
        bank: 0,
        slope: (next[1] - prev[1]) / (2 * this.spacing),
      };
    });
    // curvature from the change of tangent; right = (-tz, tx)
    this.samples.forEach((s, i) => {
      const a = this.samples[(i - 4 + this.count) % this.count];
      const b = this.samples[(i + 4) % this.count];
      const dot = (b.tx - a.tx) * -s.tz + (b.tz - a.tz) * s.tx;
      s.k = dot / (8 * this.spacing);
      s.bank = Math.max(-0.2, Math.min(0.2, s.k * 34));
    });

    this.shortcut = this.placeShortcut();
    if (def.rooftops) {
      this.buildRooftops();
      this.checkpoints = [this.safeCheckpoint(this.length / 3), this.safeCheckpoint((this.length * 2) / 3)];
    } else {
      this.checkpoints = [this.length / 3, (this.length * 2) / 3];
    }
    this.placeProps();
  }

  private buildRooftops(): void {
    const layout = this.def.rooftops!;
    const L = this.length;
    const sorted = [...layout.gaps].sort((a, b) => a.at - b.at);
    let prevTo = 0;
    let prevElev = layout.baseElevation;
    let prevKind: TerraceKind = 'residential';

    for (let i = 0; i < sorted.length; i++) {
      const g = sorted[i];
      const from = g.at * L;
      const to = from + g.width;
      this.terraces.push({ from: prevTo, to: from, elevation: prevElev, kind: prevKind });
      const rampS = from - g.rampLen;
      const respawnS = to + 14;
      this.gaps.push({
        id: i,
        from,
        to,
        rampS,
        landS: to,
        fromElevation: prevElev,
        toElevation: g.toElevation,
        respawnS,
      });
      this.ramps.push({
        s: rampS,
        d: 0,
        half: g.rampHalf,
        len: g.rampLen,
        height: g.rampHeight,
        kind: 'flat',
      });
      prevTo = to;
      prevElev = g.toElevation;
      prevKind = g.kind;
    }
    this.terraces.push({ from: prevTo, to: L, elevation: layout.baseElevation, kind: prevKind });

    // Align sample elevations with terraces so Track.pointAt matches rooftop surfaces.
    for (let i = 0; i < this.count; i++) {
      const s = i * this.spacing;
      const t = this.terraceAt(s);
      if (t) {
        this.samples[i].y = t.elevation;
      } else {
        const g = this.gapAt(s)!;
        const u = (s - g.from) / Math.max(1, g.to - g.from);
        this.samples[i].y = g.fromElevation + (g.toElevation - g.fromElevation) * u;
      }
      this.samples[i].slope = 0;
    }
  }

  private safeCheckpoint(target: number): number {
    if (this.terraces.length === 0) return target;
    const t = this.terraceAt(target);
    if (t && target - t.from > 20 && t.to - target > 25) return target;
    // Pick midpoint of the terrace nearest to target
    let best = this.terraces[0];
    let bestDist = Infinity;
    for (const seg of this.terraces) {
      const mid = (seg.from + seg.to) / 2;
      const d = Math.abs(mid - target);
      if (d < bestDist && seg.to - seg.from > 40) {
        best = seg;
        bestDist = d;
      }
    }
    return (best.from + best.to) / 2;
  }

  gapAt(s: number): Gap | null {
    if (this.gaps.length === 0) return null;
    const v = this.wrap(s);
    for (const g of this.gaps) {
      if (v >= g.from && v < g.to) return g;
    }
    return null;
  }

  terraceAt(s: number): TerraceSegment | null {
    if (this.terraces.length === 0) return null;
    const v = this.wrap(s);
    for (const t of this.terraces) {
      if (v >= t.from && v <= t.to) return t;
    }
    return null;
  }

  surfaceElevation(s: number): number | null {
    if (this.terraces.length === 0) return this.sample(s).y;
    const t = this.terraceAt(s);
    return t ? t.elevation : null;
  }

  /** The cut-through sits on the inside of the tightest bend, so it really is shorter. */
  private placeShortcut(): Shortcut {
    const span = 300;
    let best = 0;
    let from = 400;
    let sum = 0;
    for (let s = 250; s < this.length - span - 150; s += 20) {
      let total = 0;
      for (let o = 60; o < span - 60; o += 12) total += this.sample(s + o).k;
      if (Math.abs(total) > best) {
        best = Math.abs(total);
        from = s;
        sum = total;
      }
    }
    return { from, to: from + span, side: sum >= 0 ? 1 : -1, offset: 21, half: 4.5 };
  }

  private placeProps(): void {
    const L = this.length;
    const sc = this.shortcut;
    const clear = (s: number) => {
      let v = s;
      // keep ramps and pads away from the fork itself, gaps, and respawn points
      for (let tries = 0; tries < 12; tries++) {
        v = ((v % L) + L) % L;
        const inFork = this.terraces.length === 0 && v > sc.from - 60 && v < sc.to + 40;
        const nearGap = this.gaps.some((g) => v > g.rampS - 25 && v < g.respawnS + 16);
        if (!inFork && !nearGap) break;
        v += 45;
      }
      return v % L;
    };
    if (this.terraces.length === 0) {
      const ramp = (f: number, d: number, kind: Ramp['kind']) =>
        this.ramps.push({ s: clear(f * L), d, half: kind === 'barrel' ? 2.4 : 3.2, len: 13, height: 2.3, kind });
      ramp(0.17, -3.5, 'flat');
      ramp(0.39, 4, 'barrel');
      ramp(0.61, 0, 'flat');
      ramp(0.83, -4, 'barrel');
    }

    for (const [f, d] of [
      [0.08, 3],
      [0.29, -5],
      [0.5, 0],
      [0.72, 5],
      [0.92, -2],
    ]) {
      const s = clear(f * L);
      if (!this.gapAt(s)) this.pads.push({ s, d });
    }
    if (this.terraces.length === 0) {
      const mid = (sc.from + sc.to) / 2;
      this.pads.push({ s: mid - 30, d: sc.side * sc.offset });
      for (let j = 0; j < 4; j++) this.bottles.push({ s: mid + j * 10, d: sc.side * sc.offset, kind: 'yellow' });
    }

    for (let i = 0; i < 14; i++) {
      const s = clear(((i + 0.6) / 14) * L);
      const lane = [-5.5, 0, 5.5][(i * 2) % 3];
      for (let j = 0; j < 3; j++) {
        const bs = s + j * 9;
        if (!this.gapAt(bs)) this.bottles.push({ s: bs, d: lane, kind: i % 4 === 1 ? 'yellow' : 'blue' });
      }
    }
  }

  wrap(s: number): number {
    return ((s % this.length) + this.length) % this.length;
  }

  /** Interpolated sample; `out` lets hot paths avoid allocating. */
  sample(s: number, out: Sample = { x: 0, y: 0, z: 0, tx: 0, tz: 1, k: 0, bank: 0, slope: 0 }): Sample {
    const f = this.wrap(s) / this.spacing;
    const i = Math.floor(f) % this.count;
    const t = f - Math.floor(f);
    const a = this.samples[i];
    const b = this.samples[(i + 1) % this.count];
    out.x = a.x + (b.x - a.x) * t;
    out.y = a.y + (b.y - a.y) * t;
    out.z = a.z + (b.z - a.z) * t;
    out.tx = a.tx + (b.tx - a.tx) * t;
    out.tz = a.tz + (b.tz - a.tz) * t;
    const len = Math.hypot(out.tx, out.tz);
    out.tx /= len;
    out.tz /= len;
    out.k = a.k + (b.k - a.k) * t;
    out.bank = a.bank + (b.bank - a.bank) * t;
    out.slope = a.slope + (b.slope - a.slope) * t;
    return out;
  }

  /** World position of (s, d) at `height` above the road. */
  pointAt(s: number, d: number, height: number, out: { x: number; y: number; z: number }, tmp?: Sample): Sample {
    const p = this.sample(s, tmp);
    out.x = p.x - p.tz * d;
    out.z = p.z + p.tx * d;
    out.y = p.y - d * p.bank + height;
    return p;
  }

  /** Lateral centre of the cut-through at s, or null outside it. */
  shortcutCentre(s: number): number | null {
    if (this.terraces.length > 0) return null;
    const sc = this.shortcut;
    const v = this.wrap(s);
    if (v < sc.from || v > sc.to) return null;
    const u = (v - sc.from) / (sc.to - sc.from);
    return sc.side * sc.offset * smooth(0, 0.22, u) * (1 - smooth(0.78, 1, u));
  }

  /** The drivable band containing (or nearest to) `d`. */
  corridor(s: number, d: number, out: Corridor = { min: 0, max: 0 }): Corridor {
    out.min = -HALF_WIDTH;
    out.max = HALF_WIDTH;
    const c = this.shortcutCentre(s);
    if (c === null) return out;
    const { side, half } = this.shortcut;
    const inner = Math.abs(c) - half;
    if (inner <= HALF_WIDTH) {
      // still joined to the main road
      if (side > 0) out.max = Math.max(HALF_WIDTH, c + half);
      else out.min = Math.min(-HALF_WIDTH, c - half);
    } else if (d * side > (HALF_WIDTH + inner) / 2) {
      out.min = c - half;
      out.max = c + half;
    }
    return out;
  }
}
