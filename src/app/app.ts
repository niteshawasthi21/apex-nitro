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
import { carById, EVENTS, formatTime, ordinal, RaceEvent, StatKey, trackById } from './core/data';
import { buyUpgrade, loadSave, paintFor, SaveData, Settings, writeSave } from './core/save';
import type { GameEngine, HudSnapshot, PopupKind, RaceResult } from './game/engine';
import { GarageComponent } from './ui/garage.component';
import { HudComponent, Popup } from './ui/hud.component';
import { SettingsComponent } from './ui/settings.component';
import { TouchControlsComponent } from './ui/touch-controls.component';

type Screen = 'loading' | 'menu' | 'garage' | 'tracks' | 'settings' | 'race' | 'results' | 'error';

declare global {
  interface Window {
    /** Read-only race state for the end-to-end tests. */
    __apex?: () => ReturnType<GameEngine['debug']>;
  }
}

@Component({
  selector: 'app-root',
  imports: [GarageComponent, HudComponent, SettingsComponent, TouchControlsComponent],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  protected readonly screen = signal<Screen>('loading');
  protected readonly paused = signal(false);
  protected readonly save = signal<SaveData>(loadSave());
  protected readonly hud = signal<HudSnapshot | null>(null);
  protected readonly popups = signal<Popup[]>([]);
  protected readonly result = signal<(RaceResult & { credits: number; best: boolean }) | null>(null);
  protected engine?: GameEngine;
  private popupId = 0;
  private destroyed = false;

  protected readonly touch =
    typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches || window.innerWidth < 900);

  /** A career event opens once the one before it has been finished on the podium. */
  protected readonly events = computed(() =>
    EVENTS.map((event, i) => {
      const save = this.save();
      return {
        ...event,
        track: trackById(event.trackId),
        unlocked: i === 0 || (save.medals[EVENTS[i - 1].id] ?? 99) <= 3,
        medal: save.medals[event.id],
        bestTime: save.bestTimes[event.id],
      };
    }),
  );
  protected readonly nextEvent = computed(
    () => this.events().find((e) => e.unlocked && !(e.medal <= 3)) ?? this.events()[0],
  );
  protected readonly carName = computed(() => carById(this.save().carId).name);
  protected readonly best = computed(() => {
    const times = Object.values(this.save().bestTimes);
    return times.length ? formatTime(Math.min(...times)) : '—';
  });
  protected readonly ordinal = ordinal;
  protected readonly formatTime = formatTime;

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
    writeSave(save);
  }

  private showCar(mode: 'menu' | 'garage'): void {
    const save = this.save();
    this.engine?.showroom(mode, save.carId, paintFor(save, save.carId));
  }

  protected go(screen: 'menu' | 'garage' | 'tracks' | 'settings'): void {
    this.engine?.audio.unlock();
    this.paused.set(false);
    this.hud.set(null);
    this.showCar(screen === 'garage' ? 'garage' : 'menu');
    this.screen.set(screen);
  }

  protected start(event: RaceEvent): void {
    if (!this.engine) return;
    this.popups.set([]);
    this.paused.set(false);
    this.result.set(null);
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
    const list = this.events();
    const next = list[list.findIndex((e) => e.id === current.id) + 1];
    if (next?.unlocked) this.start(next);
    else this.go('tracks');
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
    const save = this.save();
    const { id, reward } = r.event;
    const place = [1, 0.65, 0.45][r.position - 1] ?? 0.2;
    const credits = Math.round(reward * place + r.knockdowns * 150 + r.stunts * 100 + r.score / 40);
    const best = !save.bestTimes[id] || r.time < save.bestTimes[id];
    this.persist({
      ...save,
      credits: save.credits + credits,
      wins: save.wins + (r.position === 1 ? 1 : 0),
      knockdowns: save.knockdowns + r.knockdowns,
      bestTimes: best ? { ...save.bestTimes, [id]: r.time } : save.bestTimes,
      medals: { ...save.medals, [id]: Math.min(r.position, save.medals[id] ?? 99) },
    });
    this.result.set({ ...r, credits, best });
    this.screen.set('results');
  }

  // ---------------------------------------------------------- garage + settings

  protected selectCar(carId: string): void {
    this.persist({ ...this.save(), carId });
    this.showCar('garage');
  }

  protected setPaint(color: string): void {
    const save = this.save();
    this.persist({ ...save, paints: { ...save.paints, [save.carId]: color } });
    this.showCar('garage');
  }

  protected upgrade(stat: StatKey): void {
    const next = buyUpgrade(this.save(), this.save().carId, stat);
    if (next) {
      this.persist(next);
      this.engine?.audio.pickup();
    }
  }

  protected setSettings(settings: Settings): void {
    this.persist({ ...this.save(), settings });
    this.engine?.applySettings(settings);
  }
}
