import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PMREMGenerator,
  RingGeometry,
  Scene,
  SpotLight,
  Sprite,
  SpriteMaterial,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { canvasTexture } from './model/materials';

/** Softbox studio rendered once into a PMREM map: this is what the paint reflects. */
export function createEnvironment(renderer: WebGLRenderer): WebGLRenderTarget {
  const env = new Scene();
  const box = new BoxGeometry(1, 1, 1);
  const materials: MeshBasicMaterial[] = [];
  const add = (color: number, gain: number, size: [number, number, number], pos: [number, number, number], side = false) => {
    const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(gain) });
    if (side) material.side = BackSide;
    materials.push(material);
    const mesh = new Mesh(box, material);
    mesh.scale.set(...size);
    mesh.position.set(...pos);
    env.add(mesh);
  };
  add(0x232830, 1, [30, 16, 30], [0, 6, 0], true); // walls
  add(0xffffff, 4, [3, 0.1, 11], [0, 7, 0]); // overhead softbox
  add(0xdfeaff, 2.2, [0.1, 1.2, 12], [-8, 3.2, 0]); // cool side strip
  add(0xfff0e0, 2.2, [0.1, 1.2, 12], [8, 3.2, 0]); // warm side strip
  add(0xffffff, 1.6, [8, 1.5, 0.1], [0, 3.5, -10]);
  add(0xffffff, 1.2, [8, 1.5, 0.1], [0, 3.5, 10]);
  add(0x555a63, 1, [30, 0.1, 30], [0, -1.6, 0]); // floor bounce

  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(env, 0.02);
  pmrem.dispose();
  box.dispose();
  materials.forEach((m) => m.dispose());
  return target;
}

export function createLights(shadowSize: number): Group {
  const group = new Group();
  const sun = new DirectionalLight(0xffffff, 2);
  sun.position.set(4, 7, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 });
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 4;
  const rim = new DirectionalLight(0x8fb4ff, 1.4);
  rim.position.set(-5, 3, -5);
  group.add(sun, rim, new HemisphereLight(0xdfe8ff, 0x1a1a20, 0.45));
  return group;
}

/** Showroom platform: glossy floor (mirrored on desktop), soft contact shadow, light ring. */
export function createStage(mirror: boolean): Group {
  const stage = new Group();
  stage.name = 'stage';
  const flat = <T extends Mesh>(mesh: T, y: number) => {
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    stage.add(mesh);
    return mesh;
  };
  if (mirror) {
    flat(new Reflector(new CircleGeometry(6, 96), { textureWidth: 1024, textureHeight: 1024, color: 0x777777 }), -0.004);
  }
  const floor = flat(
    new Mesh(
      new CircleGeometry(6, 96),
      new MeshStandardMaterial({
        color: 0x101217,
        roughness: 0.42,
        metalness: 0.35,
        transparent: mirror,
        opacity: mirror ? 0.86 : 1,
      }),
    ),
    0,
  );
  floor.receiveShadow = true;

  const blob = canvasTexture(256, 512, (ctx) => {
    ctx.filter = 'blur(26px)';
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.beginPath();
    ctx.roundRect(52, 56, 152, 400, 60);
    ctx.fill();
  });
  flat(new Mesh(new PlaneGeometry(2.8, 5.9), new MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })), 0.004);

  const ring = new MeshBasicMaterial({ color: new Color(0x7fb2ff).multiplyScalar(0.9) });
  flat(new Mesh(new RingGeometry(3.55, 3.575, 128), ring), 0.006);
  return stage;
}

/** Beams and glow halos for the headlamps. Kept outside the model so exports stay clean. */
export function createHeadlightFx(): Group {
  const fx = new Group();
  const glow = canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.25, 'rgba(190,215,255,0.3)');
    g.addColorStop(1, 'rgba(190,215,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  const halo = new SpriteMaterial({ map: glow, blending: AdditiveBlending, depthWrite: false });
  for (const x of [0.66, -0.66]) {
    const beam = new SpotLight(0xdbe9ff, 18, 14, 0.42, 0.8, 1.6);
    beam.position.set(x, 0.62, 2.12);
    beam.target.position.set(x * 1.4, 0, 5.5);
    const sprite = new Sprite(halo);
    sprite.position.set(x, 0.56, 2.14);
    sprite.scale.setScalar(0.55);
    fx.add(beam, beam.target, sprite);
  }
  return fx;
}
