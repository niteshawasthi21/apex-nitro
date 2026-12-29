import { Injectable, NgZone, OnDestroy, inject, signal } from '@angular/core';
import {
  ACESFilmicToneMapping,
  Color,
  Fog,
  Group,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Spherical,
  Timer,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CarDefinition } from './car-catalog';
import { CarRig } from './car-rig';
import { disposeObject } from './dispose';
import { ShowroomController } from './game/showroom.controller';
import { speedKmh, VehicleController, VehicleInput } from './game/vehicle.types';
import { createEnvironment, createHeadlightFx, createLights, createStage } from './studio';

export type CameraView = 'hero' | 'front' | 'side' | 'rear' | 'top' | 'chase';

/** [azimuth, polar] in degrees and distance in metres. Azimuth 0 looks at the nose. */
const VIEWS: Record<CameraView, [number, number, number]> = {
  hero: [38, 77, 7],
  front: [0, 82, 6.4],
  side: [90, 85, 7],
  rear: [180, 76, 6.6],
  top: [90, 4, 8],
  chase: [180, 72, 8],
};

/** One instance per Car3DComponent (provided by the component). Owns all WebGL resources. */
@Injectable()
export class Car3dService implements OnDestroy {
  private readonly zone = inject(NgZone);
  private renderer?: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(34, 1, 0.1, 80);
  private controls?: OrbitControls;
  private environment?: WebGLRenderTarget;
  private resizeObserver?: ResizeObserver;
  private visibilityObserver?: IntersectionObserver;
  private readonly timer = new Timer();
  private rig?: CarRig;
  private headlightFx?: Group;
  private controller: VehicleController = new ShowroomController();
  private tween?: { from: Spherical; to: Spherical; t: number };
  private loadId = 0;
  private compact = false;
  private headlightsOn = false;
  private paint = '#c4121c';

  private host?: HTMLElement;
  private bottomInset = 0;

  /** Written by the UI (or your game's input system), read every frame. */
  readonly input: VehicleInput = { throttle: 0, brake: 0, steer: 0 };
  readonly speed = signal(0);
  readonly stats = signal({ calls: 0, triangles: 0 });

  init(canvas: HTMLCanvasElement, host: HTMLElement): void {
    this.host = host;
    this.compact = matchMedia('(pointer: coarse)').matches || host.clientWidth < 700;
    const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // re-rendered only when something moves
    renderer.info.autoReset = false;
    this.renderer = renderer;

    this.scene.background = new Color(0x0b0d12);
    this.scene.fog = new Fog(0x0b0d12, 14, 30);
    this.environment = createEnvironment(renderer);
    this.scene.environment = this.environment.texture;
    this.scene.add(createLights(this.compact ? 1024 : 2048), createStage(!this.compact));

    const controls = new OrbitControls(this.camera, canvas);
    controls.target.set(0, 0.52, 0);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 3.4;
    controls.maxDistance = 11;
    controls.maxPolarAngle = Math.PI * 0.49; // never dip below the floor
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.1;
    controls.addEventListener('start', () => (this.tween = undefined));
    this.controls = controls;
    this.resize(host); // the aspect ratio must be known before the camera is placed
    this.camera.position.copy(this.viewPosition('hero').add(controls.target));

    this.resizeObserver = new ResizeObserver(() => this.resize(host));
    this.resizeObserver.observe(host);

    this.timer.connect(document);
    // Keep the 60 Hz loop away from change detection, and stop it while off screen.
    this.zone.runOutsideAngular(() => {
      this.visibilityObserver = new IntersectionObserver(([entry]) => {
        renderer.setAnimationLoop(entry.isIntersecting ? this.tick : null);
      });
      this.visibilityObserver.observe(host);
    });
  }

  /** Pixels covered by an overlay at the bottom; the car is framed above it. */
  setBottomInset(pixels: number): void {
    this.bottomInset = pixels;
    if (this.host) this.resize(this.host);
  }

  async loadCar(definition: CarDefinition, modelUrl?: string): Promise<CarRig | undefined> {
    const id = ++this.loadId;
    const url = modelUrl ?? definition.modelUrl;
    const model = url
      ? (await new GLTFLoader().loadAsync(url)).scene
      : definition.build!({ paint: this.paint, detail: this.compact ? 0.65 : 1 });
    // A newer request (or component destroy) happened while this one was loading.
    if (id !== this.loadId || !this.renderer) {
      disposeObject(model);
      return undefined;
    }
    model.traverse((o) => {
      if (o instanceof Mesh && !o.material.transparent) o.castShadow = o.receiveShadow = true;
    });
    this.removeCar();
    this.rig = new CarRig(model);
    this.headlightFx = createHeadlightFx();
    this.rig.root.add(this.headlightFx);
    this.scene.add(this.rig.root);
    this.rig.setPaint(this.paint);
    this.setHeadlights(this.headlightsOn);
    return this.rig;
  }

  setController(controller: VehicleController): void {
    this.controller = controller;
  }

  setPaint(color: string): void {
    this.paint = color;
    this.rig?.setPaint(color);
  }

  setHeadlights(on: boolean): void {
    this.headlightsOn = on;
    this.rig?.setHeadlights(on);
    if (this.headlightFx) this.headlightFx.visible = on;
  }

  setAutoRotate(on: boolean): void {
    if (this.controls) this.controls.autoRotate = on;
  }

  setView(view: CameraView): void {
    if (!this.controls) return;
    const from = new Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    const to = new Spherical().setFromVector3(this.viewPosition(view));
    // turn the short way round
    to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
    this.tween = { from, to, t: 0 };
  }

  /** Binary glTF of the car (wheel hierarchy and material names included). */
  async exportGlb(): Promise<ArrayBuffer> {
    if (!this.rig) throw new Error('No car loaded');
    const model = this.rig.model.clone(true);
    for (const o of model.children) {
      if (o.name.startsWith('wheel_')) o.rotation.set(0, 0, 0);
    }
    model.traverse((o) => {
      if (o.name.startsWith('spin_')) o.rotation.set(0, 0, 0);
    });
    return (await new GLTFExporter().parseAsync(model, { binary: true })) as ArrayBuffer;
  }

  ngOnDestroy(): void {
    this.loadId++;
    this.renderer?.setAnimationLoop(null);
    this.resizeObserver?.disconnect();
    this.visibilityObserver?.disconnect();
    this.timer.dispose();
    this.controls?.dispose();
    this.removeCar();
    disposeObject(this.scene);
    this.scene.clear();
    this.environment?.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
    this.renderer = undefined;
  }

  private removeCar(): void {
    if (!this.rig) return;
    this.scene.remove(this.rig.root);
    disposeObject(this.rig.root);
    this.rig = this.headlightFx = undefined;
  }

  private viewPosition(view: CameraView): Vector3 {
    const [azimuth, polar, distance] = VIEWS[view];
    const rad = Math.PI / 180;
    // pull back on narrow (portrait) screens so the whole car stays in frame
    const fit = Math.min(1.5, Math.max(1, 1.35 / this.camera.aspect));
    return new Vector3().setFromSphericalCoords(distance * fit, polar * rad, azimuth * rad);
  }

  private resize(host: HTMLElement): void {
    const { clientWidth: w, clientHeight: h } = host;
    if (!this.renderer || !w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.compact ? 1.5 : 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // portrait screens: open up the lens so the car's length still fits
    this.camera.fov = (2 * Math.atan(Math.max(Math.tan((17 * Math.PI) / 180), 0.24 / this.camera.aspect)) * 180) / Math.PI;
    this.camera.setViewOffset(w, h, 0, Math.min(this.bottomInset, h * 0.4) / 2, w, h);
    if (this.controls) this.controls.maxDistance = Math.max(11, 11 / this.camera.aspect);
  }

  private readonly tick = (time: number): void => {
    const { renderer, controls } = this;
    if (!renderer || !controls) return;
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.05);

    if (this.tween) {
      const { from, to } = this.tween;
      const t = (this.tween.t = Math.min(1, this.tween.t + dt / 0.9));
      const e = t * t * (3 - 2 * t);
      this.camera.position
        .setFromSphericalCoords(
          from.radius + (to.radius - from.radius) * e,
          from.phi + (to.phi - from.phi) * e,
          from.theta + (to.theta - from.theta) * e,
        )
        .add(controls.target);
      this.camera.lookAt(controls.target);
      if (t === 1) this.tween = undefined;
    } else {
      controls.update(dt);
    }

    if (this.rig) {
      const state = this.controller.update(dt, this.input);
      this.rig.applyState(state, dt);
      this.rig.setBrakeLights(state.braking);
      const moving = Math.abs(state.speed) > 0.01 || Math.abs(state.steerAngle) > 0.001;
      if (moving) renderer.shadowMap.needsUpdate = true;
      const kmh = Math.round(speedKmh(state));
      if (kmh !== this.speed()) this.speed.set(kmh);
    }
    if (renderer.info.render.frame < 3) renderer.shadowMap.needsUpdate = true;

    renderer.info.reset();
    renderer.render(this.scene, this.camera);
    const { calls, triangles } = renderer.info.render;
    if (Math.abs(calls - this.stats().calls) > 2) this.stats.set({ calls, triangles });
  };
}
