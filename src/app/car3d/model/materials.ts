import {
  CanvasTexture,
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

/**
 * Material names are the contract between the visual model and `CarRig`:
 * a custom GLB that uses the same names gets paint and light control for free.
 */
export const MATERIAL_NAMES = {
  paint: 'CarPaint',
  headlight: 'HeadlightLED',
  taillight: 'TailLightLED',
} as const;

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function named<T extends MeshStandardMaterial>(material: T, name: string): T {
  material.name = name;
  return material;
}

export function createCarMaterials(paintColor: string) {
  const weave = canvasTexture(64, 64, (ctx) => {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 4 < 2 ? '#3a3d42' : '#17191c';
        ctx.fillRect(x * 8, y * 8, 8, 8);
      }
    }
  });
  weave.colorSpace = SRGBColorSpace;
  weave.repeat.set(9, 9);

  return {
    paint: named(
      new MeshPhysicalMaterial({
        color: new Color(paintColor),
        metalness: 0.72,
        roughness: 0.34,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
      }),
      MATERIAL_NAMES.paint,
    ),
    glass: named(
      new MeshPhysicalMaterial({
        color: 0x0c141c,
        metalness: 0,
        roughness: 0.02,
        transparent: true,
        opacity: 0.62,
        clearcoat: 1,
        envMapIntensity: 2,
        depthWrite: false,
        side: DoubleSide,
      }),
      'Glass',
    ),
    lens: named(
      new MeshPhysicalMaterial({
        color: 0x0a0c10,
        metalness: 0.4,
        roughness: 0.04,
        clearcoat: 1,
        envMapIntensity: 1.8,
      }),
      'LampHousing',
    ),
    carbon: named(
      new MeshPhysicalMaterial({
        map: weave,
        metalness: 0.4,
        roughness: 0.42,
        clearcoat: 0.8,
        clearcoatRoughness: 0.12,
        envMapIntensity: 0.5,
        side: DoubleSide,
      }),
      'Carbon',
    ),
    black: named(
      new MeshStandardMaterial({ color: 0x07080a, roughness: 0.55, metalness: 0.2, side: DoubleSide }),
      'MatteBlack',
    ),
    interior: named(
      new MeshStandardMaterial({ color: 0x17181b, roughness: 0.75, side: DoubleSide }),
      'Interior',
    ),
    accent: named(new MeshStandardMaterial({ color: 0x8c1d18, roughness: 0.6 }), 'Leather'),
    chrome: named(
      new MeshStandardMaterial({ color: 0xc9ced6, metalness: 1, roughness: 0.18 }),
      'Chrome',
    ),
    exhaust: named(
      new MeshStandardMaterial({ color: 0x8d8478, metalness: 1, roughness: 0.3, side: DoubleSide }),
      'Titanium',
    ),
    headlight: named(
      new MeshStandardMaterial({ color: 0xaab4c0, emissive: 0xdbe9ff, emissiveIntensity: 0, roughness: 0.2 }),
      MATERIAL_NAMES.headlight,
    ),
    taillight: named(
      new MeshStandardMaterial({ color: 0x3a0205, emissive: 0xff0a14, emissiveIntensity: 0.9, roughness: 0.25 }),
      MATERIAL_NAMES.taillight,
    ),
  };
}

export type CarMaterials = ReturnType<typeof createCarMaterials>;
