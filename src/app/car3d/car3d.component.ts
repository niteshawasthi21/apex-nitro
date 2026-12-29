import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
  DestroyRef,
} from '@angular/core';
import { CAR_CATALOG, CarDefinition } from './car-catalog';
import { CarRig } from './car-rig';
import { CameraView, Car3dService } from './car3d.service';
import { VehicleController } from './game/vehicle.types';

@Component({
  selector: 'app-car-3d',
  templateUrl: './car3d.component.html',
  styleUrl: './car3d.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [Car3dService],
})
export class Car3DComponent {
  /** Hide the built-in panel when your game draws its own HUD. */
  readonly showControls = input(true);
  /** Optional GLB that replaces the built-in geometry. */
  readonly modelUrl = input<string>();
  /** Your physics. Defaults to the stationary showroom controller. */
  readonly controller = input<VehicleController>();
  /** Emits after each car is loaded: keep the rig for gameplay code. */
  readonly carReady = output<CarRig>();

  protected readonly car3d = inject(Car3dService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  protected readonly cars = CAR_CATALOG;
  protected readonly views: CameraView[] = ['hero', 'front', 'side', 'rear', 'top', 'chase'];
  protected readonly colors = [
    { name: 'Rosso', value: '#c4121c' },
    { name: 'Solar yellow', value: '#f2b400' },
    { name: 'Papaya', value: '#ff5f0a' },
    { name: 'Verde', value: '#4caf1a' },
    { name: 'Abyss blue', value: '#0b47b5' },
    { name: 'Violet', value: '#4b1f8f' },
    { name: 'Pearl white', value: '#e9ecef' },
    { name: 'Obsidian', value: '#15171b' },
  ];

  protected readonly selected = signal<CarDefinition>(CAR_CATALOG[0]);
  protected readonly paint = signal(CAR_CATALOG[0].paint);
  protected readonly headlights = signal(false);
  protected readonly autoRotate = signal(true);
  protected readonly throttle = signal(0);
  protected readonly steer = signal(0);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly ready = signal(false);

  constructor() {
    let panelObserver: ResizeObserver | undefined;
    inject(DestroyRef).onDestroy(() => panelObserver?.disconnect());
    effect(() => {
      const panel = this.panel()?.nativeElement;
      panelObserver?.disconnect();
      if (!panel) return this.car3d.setBottomInset(0);
      panelObserver = new ResizeObserver(() => this.car3d.setBottomInset(panel.offsetHeight));
      panelObserver.observe(panel);
    });

    afterNextRender(() => {
      try {
        this.car3d.init(this.canvas().nativeElement, this.host.nativeElement);
        this.ready.set(true);
      } catch (e) {
        console.error(e);
        this.loading.set(false);
        this.error.set('WebGL is not available in this browser.');
      }
    });

    effect(() => {
      const controller = this.controller();
      if (controller) this.car3d.setController(controller);
    });

    effect(() => {
      if (this.ready()) void this.load(this.selected(), this.modelUrl());
    });
  }

  private async load(definition: CarDefinition, url?: string): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    // let the spinner paint before the synchronous geometry build
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const rig = await this.car3d.loadCar(definition, url);
      if (rig) this.carReady.emit(rig);
    } catch (e) {
      console.error(e);
      this.error.set(`Could not load ${url ?? definition.name}.`);
    }
    this.loading.set(false);
  }

  protected selectCar(definition: CarDefinition): void {
    this.selected.set(definition);
    this.setPaint(definition.paint);
  }

  protected setPaint(color: string): void {
    this.paint.set(color);
    this.car3d.setPaint(color);
  }

  protected toggleHeadlights(): void {
    this.headlights.update((on) => !on);
    this.car3d.setHeadlights(this.headlights());
  }

  protected toggleRotate(): void {
    this.autoRotate.update((on) => !on);
    this.car3d.setAutoRotate(this.autoRotate());
  }

  protected setThrottle(event: Event): void {
    const value = +(event.target as HTMLInputElement).value;
    this.throttle.set(value);
    this.car3d.input.throttle = value / 100;
  }

  protected setSteer(event: Event): void {
    const value = +(event.target as HTMLInputElement).value;
    this.steer.set(value);
    this.car3d.input.steer = -value / 100;
  }

  protected brake(on: boolean): void {
    this.car3d.input.brake = on ? 1 : 0;
    if (on) {
      this.throttle.set(0);
      this.car3d.input.throttle = 0;
    }
  }

  protected async downloadGlb(): Promise<void> {
    const data = await this.car3d.exportGlb();
    const url = URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' }));
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `${this.selected().id}.glb`,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
