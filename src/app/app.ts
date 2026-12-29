import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  carById,
  CarCosmetics,
  EquipmentCategory,
  eventById,
  EVENTS,
  formatTime,
  ordinal,
  RaceEvent,
  trackById,
  TRACKS,
} from './core/data';
import {
  applyRaceCompletion,
  buyCar,
  buyCosmetic,
  buyEquipment,
  cosmeticsFor,
  equipEquipment,
  isCosmeticOwned,
  isLevelUnlocked,
  loadSave,
  nextPlayableLevelId,
  paintFor,
  SaveData,
  selectUnlockedCar,
  setCosmetic,
  Settings,
  unequipEquipment,
  writeSave,
} from './core/save';
import type { GameEngine, HudSnapshot, PopupKind, RaceResult } from './game/engine';
import { CarSelectComponent } from './ui/car-select.component';
import { GarageComponent } from './ui/garage.component';
import { HudComponent, Popup } from './ui/hud.component';
import { LevelSelectComponent } from './ui/level-select.component';
import { MapSelectComponent } from './ui/map-select.component';
import { ProgressComponent } from './ui/progress.component';
import { SettingsComponent } from './ui/settings.component';
import { TouchControlsComponent } from './ui/touch-controls.component';

type Screen =
  | 'loading'
  | 'menu'
  | 'car-select'
  | 'garage'
  | 'maps'
  | 'levels'
  | 'progress'
  | 'settings'
  | 'race'
  | 'results'
  | 'error';

declare global {
  interface Window {
    /** Read-only race state for the end-to-end tests. */
    __apex?: () => ReturnType<GameEngine['debug']>;
  }
}

@Component({
  selector: 'app-root',
  imports: [
    CarSelectComponent,
    GarageComponent,
    HudComponent,
    LevelSelectComponent,
    MapSelectComponent,
    ProgressComponent,
    SettingsComponent,
    TouchControlsComponent,
  ],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  protected readonly screen = signal<Screen>('loading');
  protected readonly paused = signal(false);
  protected readonly save = signal<SaveData>(loadSave());
  protected readonly selectedMapId = signal<string>(TRACKS[0].id);
  protected readonly newlyUnlockedMap = signal<string | null>(null);
  protected readonly storageWarning = signal(false);
  protected readonly hud = signal<HudSnapshot | null>(null);
  protected readonly popups = signal<Popup[]>([]);
  protected readonly result = signal<
    (RaceResult & { credits: number; best: boolean; newlyUnlockedMap: string | null; campaignCompleted: boolean }) | null
  >(null);
  protected engine?: GameEngine;
  private popupId = 0;
  private destroyed = false;

  protected readonly touch =
    typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || window.innerWidth < 900);

  protected readonly currentEvent = computed(() => {
    const s = this.save();
    const ev = eventById(s.currentLevelId) ?? eventById(nextPlayableLevelId(s)) ?? EVENTS[0];
    return { ...ev, track: trackById(ev.trackId) };
  });
  protected readonly totalLevels = EVENTS.length;
  protected readonly carName = computed(() => carById(this.save().carId).name);
  protected readonly best = computed(() => {
    const times = Object.values(this.save().bestTimes);
    return times.length ? formatTime(Math.min(...times)) : '—';
  });
  protected readonly ordinal = ordinal;
  protected readonly formatTime = formatTime;
  protected readonly trackById = trackById;

  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => {
      this.destroyed = true;
      this.engine?.dispose();
      delete window.__apex;
    });
    afterNextRender(() => void this.boot());
  }

  private async boot(): Promise<void> {
    try {
      // three.js and the game are a separate chunk, so the shell paints first
      const { GameEngine } = await import('./game/engine');
      await document.fonts?.load('700 40px Orbitron').catch(() => undefined);
      if (this.destroyed) return;
      this.engine = new GameEngine(
        this.stage().nativeElement,
        {
          hud: (h) => this.hud.set(h),
          popup: (text, kind) => this.popup(text, kind),
          finish: (r) => this.finish(r),
          pause: () => this.togglePause(),
        },
        this.save().settings,
      );
      window.__apex = () => this.engine?.debug() ?? null;
      this.showCar('menu');
      this.screen.set('menu');
    } catch (error) {
      console.error(error);
      this.screen.set('error');
    }
  }

  private persist(save: SaveData): void {
    this.save.set(save);
    this.storageWarning.set(!writeSave(save));
  }

  private showCar(mode: 'menu' | 'garage', carId?: string): void {
    const save = this.save();
    const id = carId ?? save.carId;
    this.engine?.showroom(mode, id, paintFor(save, id), cosmeticsFor(save, id));
  }

  protected go(screen: 'menu' | 'car-select' | 'garage' | 'maps' | 'levels' | 'progress' | 'settings'): void {
    this.engine?.audio.unlock();
    this.paused.set(false);
    this.hud.set(null);
    if (screen !== 'maps') this.newlyUnlockedMap.set(null);
    this.showCar(screen === 'garage' || screen === 'car-select' ? 'garage' : 'menu');
    this.screen.set(screen);
  }

  protected openMap(mapId: string): void {
    if (!this.save().unlockedMaps.includes(mapId)) return;
    this.selectedMapId.set(mapId);
    this.newlyUnlockedMap.set(null);
    this.screen.set('levels');
  }

  protected start(event: RaceEvent): void {
    if (!this.engine || !isLevelUnlocked(this.save(), event.id)) return;
    this.popups.set([]);
    this.paused.set(false);
    this.result.set(null);
    this.newlyUnlockedMap.set(null);
    this.screen.set('race');
    this.engine.startRace(event, this.save());
    (document.activeElement as HTMLElement | null)?.blur();
  }

  protected restart(): void {
    const event = this.result()?.event;
    if (event) return this.start(event);
    this.popups.set([]);
    this.paused.set(false);
    this.engine?.restartRace();
  }

  protected nextRace(): void {
    const current = this.result()!.event;
    const idx = EVENTS.findIndex((e) => e.id === current.id);
    const next = EVENTS[idx + 1];
    if (next && isLevelUnlocked(this.save(), next.id)) {
      this.start(next);
    } else if (this.result()?.newlyUnlockedMap) {
      this.newlyUnlockedMap.set(this.result()!.newlyUnlockedMap);
      this.go('maps');
    } else {
      this.selectedMapId.set(current.mapId);
      this.go('levels');
    }
  }

  protected togglePause(): void {
    if (this.screen() !== 'race') return;
    const paused = !this.paused();
    this.paused.set(paused);
    this.engine?.setPaused(paused);
  }

  private popup(text: string, kind: PopupKind): void {
    const id = ++this.popupId;
    this.popups.update((list) => [...list.filter((p) => p.text !== text).slice(-2), { id, text, kind }]);
    setTimeout(() => this.popups.update((list) => list.filter((p) => p.id !== id)), 1500);
  }

  private finish(r: RaceResult): void {
    const outcome = applyRaceCompletion(
      this.save(),
      r.event.id,
      r.position,
      r.time,
      r.knockdowns,
      r.stunts,
      r.score,
      r.event.reward,
    );
    this.persist(outcome.save);
    if (outcome.newlyUnlockedMap) this.newlyUnlockedMap.set(outcome.newlyUnlockedMap);
    this.result.set({
      ...r,
      credits: outcome.creditsEarned,
      best: outcome.isNewBest,
      newlyUnlockedMap: outcome.newlyUnlockedMap,
      campaignCompleted: outcome.campaignCompleted,
    });
    this.screen.set('results');
  }

  // ---------------------------------------------------------- car select, garage + settings

  protected previewCar(carId: string): void {
    this.showCar('garage', carId);
  }

  protected buyCarAction(carId: string): void {
    const next = buyCar(this.save(), carId);
    if (next) {
      this.persist(next);
      this.engine?.audio.pickup();
    }
  }

  protected selectCar(carId: string): void {
    const next = selectUnlockedCar(this.save(), carId);
    if (next) {
      this.persist(next);
      this.showCar('garage', carId);
    }
  }

  protected setPaint(color: string): void {
    const save = this.save();
    this.persist({ ...save, paints: { ...save.paints, [save.carId]: color } });
    this.showCar('garage');
  }

  protected buyEquipAction(itemId: string): void {
    const next = buyEquipment(this.save(), this.save().carId, itemId);
    if (next) {
      this.persist(next);
      this.engine?.audio.pickup();
    }
  }

  protected equipAction(itemId: string): void {
    const next = equipEquipment(this.save(), this.save().carId, itemId);
    if (next) {
      this.persist(next);
      this.engine?.audio.pickup();
    }
  }

  protected unequipAction(category: EquipmentCategory): void {
    const next = unequipEquipment(this.save(), this.save().carId, category);
    if (next) this.persist(next);
  }

  protected cosmeticAction(e: { kind: keyof CarCosmetics; value: string; price: number }): void {
    const save = this.save();
    const carId = save.carId;
    const next = isCosmeticOwned(save, carId, e.kind, e.value)
      ? setCosmetic(save, carId, e.kind, e.value)
      : buyCosmetic(save, carId, e.kind, e.value, e.price);
    if (next) {
      this.persist(next);
      this.showCar('garage');
      this.engine?.audio.pickup();
    }
  }

  protected setSettings(settings: Settings): void {
    this.persist({ ...this.save(), settings });
    this.engine?.applySettings(settings);
  }
}
