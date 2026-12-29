import {
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  MeshStandardMaterial,
  Path,
  RingGeometry,
  Shape,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
} from 'three';
import { PartBin } from './geometry-utils';
import { canvasTexture } from './materials';

export function createWheelMaterials() {
  const tread = canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 9;
    for (let y = -64; y < 192; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y + 30);
      ctx.lineTo(52, y);
      ctx.moveTo(128, y + 30);
      ctx.lineTo(76, y);
      ctx.stroke();
    }
  });
  tread.repeat.set(36, 1);

  const sidewall = canvasTexture(1024, 1024, (ctx) => {
    ctx.fillStyle = '#121316';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.translate(512, 512);
    ctx.strokeStyle = '#2a2c31';
    ctx.lineWidth = 5;
    for (const r of [500, 486, 386]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#9a9da3';
    ctx.textAlign = 'center';
    const write = (text: string, mid: number, size: number) => {
      ctx.font = `700 ${size}px Arial, sans-serif`;
      let angle = mid - ctx.measureText(text).width / 2 / 435;
      for (const ch of text) {
        const half = ctx.measureText(ch).width / 2 / 435;
        angle += half;
        ctx.save();
        ctx.rotate(angle);
        ctx.fillText(ch, 0, -418);
        ctx.restore();
        angle += half;
      }
    };
    write('V E R T E X   R S', 0, 62);
    write('325/30 ZR21', Math.PI, 46);
  });
  sidewall.colorSpace = SRGBColorSpace;

  const make = (name: string, p: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
    const m = new MeshStandardMaterial(p);
    m.name = name;
    return m;
  };
  return {
    rubber: make('TireTread', { color: 0x141518, roughness: 0.92, bumpMap: tread, bumpScale: 2.5 }),
    sidewall: make('TireSidewall', { map: sidewall, roughness: 0.82 }),
    alloy: make('Alloy', { color: 0x9ea4ae, metalness: 1, roughness: 0.24 }),
    dark: make('AlloyDark', { color: 0x1b1d21, metalness: 0.85, roughness: 0.38 }),
    disc: make('BrakeDisc', { color: 0x6c6f74, metalness: 0.9, roughness: 0.45 }),
    caliper: make('Caliper', { color: 0xd8a200, metalness: 0.4, roughness: 0.35 }),
  };
}
export type WheelMaterials = ReturnType<typeof createWheelMaterials>;

/**
 * One wheel assembly, built for the +X (left) side. Node layout:
 *   wheel_XX (steering + suspension) -> spin_XX (rolls about X) + hub (brakes)
 */
export function buildWheel(id: string, radius: number, width: number, m: WheelMaterials, detail: number): Group {
  const seg = Math.round(72 * detail);
  const hw = width / 2;
  const rim = radius * 0.74;
  const spin = new PartBin();
  const axial = <T extends { rotateZ(a: number): T }>(g: T) => g.rotateZ(-Math.PI / 2);

  // tyre tread band with two circumferential grooves (lathe axis -> car X)
  const profile: [number, number][] = [
    [radius - 0.035, -hw], [radius - 0.008, -hw + 0.022], [radius, -hw + 0.045],
    [radius, -width * 0.19], [radius - 0.012, -width * 0.17], [radius, -width * 0.15],
    [radius, width * 0.15], [radius - 0.012, width * 0.17], [radius, width * 0.19],
    [radius, hw - 0.045], [radius - 0.008, hw - 0.022], [radius - 0.035, hw],
  ];
  spin.add(m.rubber, axial(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), seg)));
  for (const side of [1, -1]) {
    const wall = new RingGeometry(rim, radius - 0.035, seg, 1);
    // RingGeometry UVs are planar over the outer radius, which suits the lettering texture.
    spin.add(m.sidewall, wall.rotateY((side * Math.PI) / 2).translate(side * hw, 0, 0));
  }
  // barrel and polished lips
  const barrel: Vector2[] = [new Vector2(rim, -hw), new Vector2(rim - 0.025, -hw + 0.02), new Vector2(rim - 0.035, hw - 0.04), new Vector2(rim, hw)];
  spin.add(m.dark, axial(new LatheGeometry(barrel.reverse(), seg)));
  spin.add(m.dark, axial(new LatheGeometry(barrel.slice().reverse(), seg)));
  for (const x of [hw, -hw]) {
    spin.add(m.alloy, new TorusGeometry(rim - 0.006, 0.012, 10, seg).rotateY(Math.PI / 2).translate(x, 0, 0));
  }

  // five split spokes: a disc with ten teardrop windows cut out of it
  const face = new Shape().absarc(0, 0, rim - 0.012, 0, Math.PI * 2, false);
  const hole = (from: number, to: number, r0: number, r1: number, pinch: number) => {
    const at = (a: number, r: number) => new Vector2(Math.cos(a) * r, Math.sin(a) * r);
    const points: Vector2[] = [];
    for (let i = 0; i <= 8; i++) points.push(at(from + ((to - from) * i) / 8, r1));
    points.push(at(to - (to - from) * pinch, r0), at(from + (to - from) * pinch, r0));
    face.holes.push(new Path(points));
  };
  const step = (Math.PI * 2) / 5;
  for (let i = 0; i < 5; i++) {
    const a = i * step + Math.PI / 2;
    hole(a + 0.19, a + step - 0.19, rim * 0.34, rim - 0.04, 0.34); // gap between spoke pairs
    hole(a - 0.085, a + 0.085, rim * 0.62, rim - 0.04, 0.42); // slot splitting each spoke
  }
  const spokes = new ExtrudeGeometry(face, {
    depth: 0.022, bevelThickness: 0.01, bevelSize: 0.006, bevelSegments: 2, curveSegments: seg / 2,
  });
  spin.add(m.alloy, spokes.rotateY(Math.PI / 2).translate(hw - 0.055, 0, 0));
  // centre lock and lug nuts
  spin.add(m.dark, axial(new CylinderGeometry(rim * 0.2, rim * 0.25, 0.05, 32)).translate(hw - 0.015, 0, 0));
  spin.add(m.alloy, axial(new CylinderGeometry(0.032, 0.04, 0.035, 6)).translate(hw + 0.02, 0, 0));
  for (let i = 0; i < 5; i++) {
    const a = i * step + Math.PI / 2;
    spin.add(m.alloy, axial(new CylinderGeometry(0.012, 0.012, 0.02, 8))
      .translate(hw + 0.008, Math.sin(a) * rim * 0.15, Math.cos(a) * rim * 0.15));
  }

  // ---- static hub: ventilated disc and six-piston caliper
  const hub = new PartBin();
  const discR = rim * 0.8;
  for (const dx of [0.012, -0.018]) {
    hub.add(m.disc, axial(new CylinderGeometry(discR, discR, 0.012, seg)).translate(hw - 0.12 + dx, 0, 0));
  }
  hub.add(m.dark, axial(new CylinderGeometry(rim * 0.3, rim * 0.3, 0.09, 24)).translate(hw - 0.1, 0, 0));
  const arc = new Shape()
    .absarc(0, 0, discR + 0.022, -0.55, 0.55, false)
    .absarc(0, 0, discR * 0.66, 0.55, -0.55, true);
  const caliper = new ExtrudeGeometry(arc, { depth: 0.055, bevelSize: 0.008, bevelThickness: 0.008, curveSegments: 20 });
  // shape angle 0 faces rearwards after this rotation
  hub.add(m.caliper, caliper.rotateY(Math.PI / 2).translate(hw - 0.145, 0, 0));
  hub.add(m.dark, new CircleGeometry(rim - 0.04, seg).rotateY(Math.PI / 2).translate(-hw + 0.02, 0, 0));

  const wheel = new Group();
  wheel.name = `wheel_${id}`;
  const spinGroup = spin.build(`spin_${id}`);
  wheel.add(spinGroup, hub.build(`hub_${id}`));
  return wheel;
}
