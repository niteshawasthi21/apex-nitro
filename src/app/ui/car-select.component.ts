import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { CARS, carById, effectiveStats, STAT_KEYS, STAT_LABELS } from '../core/data';
import { isCarUnlocked, equippedFor, SaveData } from '../core/save';

@Component({
  selector: 'app-car-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <button type="button" class="btn ghost" data-testid="back" (click)="back.emit()">‹ BACK</button>
      <h2>SELECT CAR</h2>
      <div class="credits" data-testid="credits">¤ {{ save().credits }}</div>
    </header>

    <div class="garage-cars">
      @for (c of cars; track c.id) {
        @let unlocked = isUnlocked(c.id);
        <button
          type="button"
          class="car-tab"
          [class.active]="c.id === previewId()"
          [class.locked]="!unlocked"
          [attr.data-testid]="'car-' + c.id"
          [attr.aria-pressed]="c.id === previewId()"
          (click)="onPreview(c.id)">
          <span class="cls">{{ c.cls }}</span>{{ c.name }}
          @if (!unlocked) {
            <span class="lock-pill">🔒 ¤{{ c.unlockCost }}</span>
          } @else if (c.id === save().carId) {
            <span class="active-pill">SELECTED</span>
          }
        </button>
      }
    </div>

    <aside class="panel garage-stats">
      <h3>
        {{ car().name }}
        <small>CLASS {{ car().cls }}</small>
      </h3>
      <p class="status-line" [class.locked-text]="!previewUnlocked()">
        @if (!previewUnlocked()) {
          🔒 Locked · Purchase for ¤ {{ car().unlockCost }}
        } @else if (car().id === save().carId) {
          ✓ Currently Selected
        } @else {
          ✓ Unlocked · Ready to Select
        }
      </p>

      @for (row of rows(); track row.key) {
        <div class="stat">
          <div class="stat-head">
            <span>{{ row.label }}</span><b>{{ row.value }}</b>
          </div>
          <div class="bar"><i [style.width.%]="row.value"></i></div>
        </div>
      }

      <div class="car-actions">
        @if (!previewUnlocked()) {
          <button
            type="button"
            class="btn primary"
            data-testid="buy-car"
            [disabled]="save().credits < car().unlockCost"
            (click)="buy.emit(car().id)">
            UNLOCK CAR · ¤ {{ car().unlockCost }}
          </button>
        } @else {
          <button
            type="button"
            class="btn primary"
            data-testid="select-car"
            [disabled]="car().id === save().carId"
            (click)="select.emit(car().id)">
            {{ car().id === save().carId ? 'SELECTED' : 'SELECT THIS CAR' }}
          </button>
        }
      </div>
      <p class="tip">Drag to orbit · scroll to zoom</p>
    </aside>
  `,
})
export class CarSelectComponent {
  readonly save = input.required<SaveData>();
  readonly back = output<void>();
  readonly preview = output<string>();
  readonly select = output<string>();
  readonly buy = output<string>();

  protected readonly cars = CARS;
  private readonly focusedCarId = signal<string | null>(null);
  protected readonly previewId = computed(() => this.focusedCarId() ?? this.save().carId);
  protected readonly car = computed(() => carById(this.previewId()));
  protected readonly previewUnlocked = computed(() => isCarUnlocked(this.save(), this.previewId()));

  protected readonly rows = computed(() => {
    const car = this.car();
    const stats = effectiveStats(car, equippedFor(this.save(), car.id));
    return STAT_KEYS.map((key) => ({
      key,
      label: STAT_LABELS[key],
      value: stats[key],
    }));
  });

  protected isUnlocked(carId: string): boolean {
    return isCarUnlocked(this.save(), carId);
  }

  protected onPreview(carId: string): void {
    this.focusedCarId.set(carId);
    this.preview.emit(carId);
  }
}
