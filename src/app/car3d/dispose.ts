import { Line, Material, Mesh, Object3D, Points, Sprite, Texture } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

/** Frees every geometry, material and texture below `root` (three.js never does this itself). */
export function disposeObject(root: Object3D): void {
  const materials = new Set<Material>();
  root.traverse((o) => {
    if (o instanceof Reflector) o.dispose();
    const drawable = o instanceof Mesh || o instanceof Points || o instanceof Line;
    if (drawable) o.geometry.dispose();
    if (drawable || o instanceof Sprite) [o.material].flat().forEach((m) => materials.add(m));
    if ('isLight' in o) (o as unknown as { dispose(): void }).dispose();
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) value.dispose();
    }
    material.dispose();
  }
}
