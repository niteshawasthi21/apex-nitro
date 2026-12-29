/**
 * Owns the renderer, the fixed-timestep loop and audio. The UI talks only to this class and
 * receives throttled snapshots, so Angular never re-renders per frame.
 */
import {
  ACESFilmicToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { disposeObject } from '../car3d/dispose';
import { CarRig } from '../car3d/car-rig';
import { createEnvironment, createLights, createStage } from '../car3d/studio';
import { GameAudio } from '../core/audio';
import {
  carById,
  CarCosmetics,
  CARS,
  defaultCosmetics,
  effectiveStats,
  performanceFor,
  RaceEvent,
  trackForEvent,
} from '../core/data';
import { InputState } from '../core/input';
import { cosmeticsFor, equippedFor, paintFor, SaveData, Settings } from '../core/save';
import { buildCar } from './render/cars';
import { RaceView } from './render/race-view';
import { Controls, DT, emptyControls, LANES, NitroMode, Race, SimEvent } from './sim/race';
import { Track } from './sim/track';

export interface HudSnapshot {
  position: number;
  total: number;
  lap: number;
  laps: number;
  progress: number;
  speedKmh: number;
  nitro: number;
  nitroMode: NitroMode;
  drifting: boolean;
  airborne: boolean;
  time: number;
  penaltyTime: number;
  countdown: number; // 3,2,1 then 0
  score: number;
  shortcut: -1 | 0 | 1;
  board: { name: string; gap: number; you: boolean }[];
}

export interface RaceResult {
  event: RaceEvent;
  position: number;
  total: number;
  rawTime: number;
  penaltyTime: number;
  time: number;
  knockdowns: number;
  stunts: number;
  score: number;
  standings: { name: string; time: number; penalty: number; you: boolean }[];
}

export type PopupKind = 'info' | 'nitro' | 'shock' | 'alert';

export interface EngineCallbacks {
  hud(snapshot: HudSnapshot): void;
  popup(text: string, kind: PopupKind): void;
  finish(result: RaceResult): void;
  pause(): void;
}

export class GameEngine {
  readonly input = new InputState();
  readonly audio = new GameAudio();
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(58, 1, 0.3, 2500);
  private composer?: EffectComposer;
  private readonly environment: WebGLRenderTarget;
  // showroom
  private readonly studio = new Scene();
  private readonly orbit: OrbitControls;
  private showCar?: CarRig;
  private showKey = '';
  private showMode: 'menu' | 'garage' = 'menu';
  // race
  private readonly raceScene = new Scene();
  private view?: RaceView;
  private race?: Race;
  private event?: RaceEvent;
  private paused = false;
  private accumulator = 0;
  private slowmo = 0;
  private finishDelay = -1;
  private hudClock = 0;
  private lane = 1;
  private cut = false;
  private readonly controls = emptyControls();
  private raceArgs?: { event: RaceEvent; save: SaveData };

  private last = 0;
  private elapsed = 0;
  private frame = 0;
  private readonly cleanups: (() => void)[] = [];
  private settings: Settings;

  constructor(
    private readonly host: HTMLElement,
    private readonly callbacks: EngineCallbacks,
    settings: Settings,
  ) {
    this.settings = settings;
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.domElement.dataset['testid'] = 'game-canvas';
    host.appendChild(this.renderer.domElement);
    this.environment = createEnvironment(this.renderer);

    this.studio.environment = this.environment.texture;
    this.raceScene.environment = this.environment.texture;
    this.raceScene.environmentIntensity = 0.55;
    this.raceScene.add(this.camera); // speed lines hang off the camera
    this.studio.add(createLights(1024), createStage(false));

    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.enableDamping = true;
    this.orbit.enablePan = false;
    this.orbit.minDistance = 4.5;
    this.orbit.maxDistance = 14;
    this.orbit.maxPolarAngle = Math.PI * 0.48;
    this.orbit.target.set(0, 0.55, 0);
    this.orbit.autoRotateSpeed = 0.9;

    this.input.onPause = () => this.callbacks.pause();
    this.cleanups.push(this.input.attach());
    const observer = new ResizeObserver(() => this.resize());
    observer.observe(host);
    this.cleanups.push(() => observer.disconnect());
    const hidden = () => {
      if (document.hidden && this.race && !this.paused) this.callbacks.pause();
    };
    document.addEventListener('visibilitychange', hidden);
    this.cleanups.push(() => document.removeEventListener('visibilitychange', hidden));

    this.applySettings(settings);
    this.showroom('menu');
    this.frame = requestAnimationFrame(this.loop);
  }

  applySettings(settings: Settings): void {
    this.settings = settings;
    this.audio.setVolumes(settings);
    const high = settings.quality === 'high';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, high ? 1.75 : 1));
    this.renderer.shadowMap.enabled = high;
    this.composer?.dispose();
    this.composer = undefined;
    if (high) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.raceScene, this.camera));
      this.composer.addPass(new UnrealBloomPass(new Vector2(256, 256), 0.55, 0.45, 0.88));
      this.composer.addPass(new OutputPass());
    }
    this.resize();
  }

  private resize(): void {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.composer?.setPixelRatio(this.renderer.getPixelRatio());
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.frameShowroom();
    this.camera.updateProjectionMatrix();
    this.view?.setViewport(h * this.renderer.getPixelRatio());
  }

  // ------------------------------------------------------------- showroom

  /** Shifts the picture so the car sits in the space the menus leave free. */
  private frameShowroom(): void {
    const w = this.host.clientWidth || 1;
    const h = this.host.clientHeight || 1;
    if (this.race) return this.camera.clearViewOffset();
    const wide = w > 760;
    const garage = this.showMode === 'garage';
    const x = wide ? (garage ? 0.14 : -0.14) * w : 0;
    const y = wide ? 0 : (garage ? 0.27 : 0.14) * h;
    // portrait screens are narrow: widen the lens so the whole car still fits
    this.camera.fov = w < h ? Math.min(72, 40 + (1 - w / h) * 58) : 40;
    this.camera.setViewOffset(w, h, x, y, w, h);
  }

  /** Shows one car on the stage; the garage also lets the player orbit it. */
  showroom(mode: 'menu' | 'garage', carId?: string, paint?: string, cosmetics?: CarCosmetics): void {
    this.leaveRace();
    const id = carId ?? this.showKey.split('|')[0] ?? CARS[0].id;
    const spec = carById(id);
    const color = paint ?? this.showKey.split('|')[1] ?? spec.paints[0];
    const cos = cosmetics ?? defaultCosmetics();
    const cosKey = JSON.stringify(cos);
    const [oldId, , oldCos] = this.showKey.split('|');
    if (this.showCar && oldId === spec.id && oldCos === cosKey) {
      this.showCar.setPaint(color);
    } else {
      if (this.showCar) {
        this.studio.remove(this.showCar.root);
        disposeObject(this.showCar.root);
      }
      this.showCar = buildCar(spec.body, color, 1, cos);
      this.showCar.setHeadlights(true);
      this.studio.add(this.showCar.root);
    }
    this.showKey = `${spec.id}|${color}|${cosKey}`;
    this.showMode = mode;
    this.frameShowroom();
    this.orbit.enabled = mode === 'garage';
    this.orbit.autoRotate = true;
    this.camera.up.set(0, 1, 0);
    const portrait = this.camera.aspect < 1;
    if (this.camera.position.length() > 15 || this.camera.position.lengthSq() === 0) {
      this.camera.position.set(5.6, 2.1, 6.4);
    }
    this.orbit.minDistance = portrait ? 7 : 4.5;
    this.camera.updateProjectionMatrix();
    this.orbit.update();
  }

  // ------------------------------------------------------------- race

  startRace(event: RaceEvent, save: SaveData): void {
    this.leaveRace();
    this.raceArgs = { event, save };
    this.event = event;
    this.audio.unlock();
    const car = carById(save.carId);
    const equipped = equippedFor(save, car.id);
    const perf = performanceFor(effectiveStats(car, equipped), equipped);
    const rivals = Array.from({ length: event.rivals }, (_, i) => {
      // mostly the light bodies: a grid of detailed models would be too heavy
      const rival = CARS[(i + 1) % 3];
      return { carId: rival.id, paint: rival.paints[(i + 1) % rival.paints.length] };
    });
    this.race = new Race({
      track: new Track(trackForEvent(event)),
      laps: event.laps,
      skill: event.skill,
      player: { carId: car.id, paint: paintFor(save, car.id), perf },
      rivals,
    });
    this.view = new RaceView(
      this.raceScene,
      this.camera,
      this.race,
      this.settings.quality === 'high',
      this.settings.cameraShake,
      cosmeticsFor(save, car.id),
    );
    this.orbit.enabled = false;
    this.camera.clearViewOffset();
    this.accumulator = 0;
    this.slowmo = 0;
    this.finishDelay = -1;
    this.paused = false;
    this.lane = this.race.player.d > 0 ? 2 : 1;
    this.cut = false;
    this.input.clear();
    this.input.enabled = true;
    this.resize();
    this.audio.beep();
    this.pushHud();
  }

  restartRace(): void {
    if (this.raceArgs) this.startRace(this.raceArgs.event, this.raceArgs.save);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.input.clear();
    this.input.enabled = !paused;
    if (paused) this.audio.silence();
  }

  leaveRace(): void {
    this.view?.dispose();
    this.view = undefined;
    this.race = undefined;
    this.input.enabled = false;
    this.input.clear();
    this.audio.silence();
  }

  private readInput(race: Race): Controls {
    const c = this.controls;
    const player = race.player;
    const input = this.input;
    const left = input.consume('left');
    const right = input.consume('right');
    const brakeHeld = input.held('brake');
    const nitroPress = input.consume('nitro');
    const brakePress = input.consume('brake');

    if (this.settings.controls === 'touchdrive') {
      const sc = race.track.shortcut;
      const s = race.track.wrap(player.dist);
      const near = s > sc.from - 180 && s < sc.from + 40;
      const step = (right ? 1 : 0) - (left ? 1 : 0);
      if (step) {
        const next = this.lane + step;
        const edge = sc.side > 0 ? LANES.length - 1 : 0;
        if (this.cut) {
          if (step !== sc.side && near) this.cut = false;
        } else if (near && step === sc.side && this.lane === edge) this.cut = true;
        else this.lane = Math.max(0, Math.min(LANES.length - 1, next));
      }
      if (s > sc.to || s < sc.from - 180) this.cut = false;
      const branch = this.cut ? race.track.shortcutCentre(player.dist + 25) : null;
      const auto = race.drive(player, branch ?? LANES[this.lane]);
      c.steer = auto.steer;
      // holding drift steers into the bend so the slide still charges nitro
      if (brakeHeld) c.steer = Math.sign(race.track.sample(player.dist + 20).k || 1) * 0.6;
      c.throttle = true;
    } else {
      c.steer = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0);
      c.throttle = this.settings.autoAccelerate || input.held('throttle');
    }
    c.brake = brakeHeld;
    c.brakePress = brakePress;
    c.nitroPress = nitroPress;
    return c;
  }

  private handle(e: SimEvent, race: Race, view: RaceView): void {
    const mine = e.racer === race.player.id;
    const popup = (t: string, k: PopupKind) => this.callbacks.popup(t, k);
    if (e.type === 'shockwave') view.shockwave(e.racer);
    if (e.type === 'knockdown') view.sparks(e.value!, 45);
    if (e.type === 'wreck' && !mine) return;
    if (e.type === 'count') return void this.audio.beep();
    if (e.type === 'go') {
      popup('GO!', 'nitro');
      return void this.audio.beep(true);
    }
    if (e.type === 'bump' && mine) {
      this.audio.crash(0.4);
      view.impact(0.3);
      view.sparks(e.racer, 10);
    }
    if (e.type === 'penalty') {
      if (mine) {
        view.snapCamera();
        this.audio.crash(0.5);
        popup(e.text ?? 'MISSED JUMP +3.0s', 'alert');
      }
      return;
    }
    if (!mine) return;
    switch (e.type) {
      case 'nitro':
        this.audio.nitro();
        break;
      case 'shockwave':
        this.audio.shockwave();
        view.impact(0.7);
        popup('SHOCKWAVE', 'shock');
        break;
      case 'knockdown':
        this.audio.crash();
        view.impact(1);
        this.slowmo = 0.5;
        popup(`KNOCKDOWN ${e.text!.toUpperCase()}  +NITRO`, 'alert');
        break;
      case 'wreck':
        this.audio.crash();
        view.impact(1.2);
        popup('WRECKED', 'alert');
        break;
      case 'wall':
        this.audio.crash(0.6);
        view.impact(0.6);
        view.sparks(e.racer, 22);
        break;
      case 'land':
        this.audio.land();
        view.land();
        view.impact(0.35);
        view.sparks(e.racer, 14);
        if (e.text) popup(e.text, 'alert');
        break;
      case 'stunt':
        popup(`${e.text}  +${e.value}`, 'nitro');
        break;
      case 'bottle':
        this.audio.pickup();
        break;
      case 'pad':
        this.audio.nitro();
        popup('BOOST', 'nitro');
        break;
      case 'drift':
        popup('DRIFT CHARGE', 'info');
        break;
      case 'checkpoint':
        popup('CHECKPOINT', 'info');
        break;
      case 'lap':
        if (e.value! <= race.laps) popup(e.value === race.laps ? 'FINAL LAP' : `LAP ${e.value}`, 'info');
        break;
      case 'finish':
        popup('FINISH', 'nitro');
        this.finishDelay = 2.2;
        break;
    }
  }

  private pushHud(): void {
    const race = this.race;
    if (!race) return;
    const p = race.player;
    const order = race.standings();
    const position = order.indexOf(p) + 1;
    const L = race.track.length;
    const sc = race.track.shortcut;
    const s = race.track.wrap(p.dist);
    const near = order.slice(Math.max(0, Math.min(position - 2, order.length - 3))).slice(0, 3);
    this.callbacks.hud({
      position,
      total: order.length,
      lap: Math.min(race.laps, Math.max(1, Math.floor(p.dist / L) + 1)),
      laps: race.laps,
      progress: Math.round(Math.max(0, Math.min(1, p.dist / race.totalDistance)) * 100),
      speedKmh: Math.round(p.speed * 3.6),
      nitro: p.nitro,
      nitroMode: p.nitroMode,
      drifting: p.drifting,
      airborne: p.airborne,
      time: p.finished ? p.finishTime : race.time + p.penaltyTime,
      penaltyTime: p.penaltyTime,
      countdown: race.countdown > 1 ? Math.ceil(race.countdown - 1) : 0,
      score: Math.round(p.score),
      shortcut: race.track.terraces.length === 0 && s > sc.from - 170 && s < sc.from + 20 ? sc.side : 0,
      board: near.map((r) => ({
        name: r.name,
        you: r === p,
        gap: (r.dist - p.dist) / Math.max(20, p.speed),
      })),
    });
  }

  private result(race: Race): RaceResult {
    const p = race.player;
    // anyone still racing gets a projected time from the distance they have left
    const times = race.racers.map((r) => ({
      name: r.name,
      you: r === p,
      penalty: r.penaltyTime,
      time: r.finished ? r.finishTime : race.time + r.penaltyTime + (race.totalDistance - r.dist) / (r.perf.topSpeed * 0.9),
    }));
    times.sort((a, b) => a.time - b.time);
    return {
      event: this.event!,
      position: times.findIndex((t) => t.you) + 1,
      total: times.length,
      rawTime: p.rawFinishTime || p.finishTime,
      penaltyTime: p.penaltyTime,
      time: p.finishTime,
      knockdowns: p.knockdowns,
      stunts: p.stunts,
      score: Math.round(p.score),
      standings: times,
    };
  }

  // ------------------------------------------------------------- loop

  private readonly loop = (now: number): void => {
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000);
    this.last = now;
    this.elapsed += dt;
    const { race, view } = this;
    if (!race || !view) {
      this.orbit.update(dt);
      this.renderer.render(this.studio, this.camera);
      return;
    }
    if (!this.paused) {
      this.slowmo = Math.max(0, this.slowmo - dt);
      const simDt = dt * (this.slowmo > 0 ? 0.35 : 1);
      this.accumulator += simDt;
      while (this.accumulator >= DT) {
        view.remember();
        race.step(this.readInput(race));
        this.accumulator -= DT;
        for (const e of race.events) this.handle(e, race, view);
        race.events.length = 0;
      }
      view.update(this.accumulator / DT, simDt, dt, this.elapsed);
      const p = race.player;
      this.audio.drive(race.countdown > 1 ? 0 : p.speed / p.perf.topSpeed, p.drifting, p.airborne);

      this.hudClock += dt;
      if (this.hudClock >= 0.08) {
        this.hudClock = 0;
        this.pushHud();
      }
      if (this.finishDelay > 0 && (this.finishDelay -= dt) <= 0) {
        this.input.enabled = false;
        this.audio.silence();
        this.callbacks.finish(this.result(race));
      }
    }
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.raceScene, this.camera);
  };

  /** Read-only view of the running race, used by the end-to-end tests. */
  debug() {
    const p = this.race?.player;
    return p
      ? { dist: p.dist, d: p.d, speed: p.speed, nitro: p.nitro, nitroMode: p.nitroMode, time: this.race!.time }
      : null;
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.leaveRace();
    this.cleanups.forEach((c) => c());
    this.orbit.dispose();
    this.composer?.dispose();
    if (this.showCar) disposeObject(this.showCar.root);
    disposeObject(this.studio);
    this.environment.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
