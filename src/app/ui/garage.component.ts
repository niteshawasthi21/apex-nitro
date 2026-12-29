import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CARS, carById, effectiveStats, MAX_UPGRADE, STAT_KEYS, STAT_LABELS, StatKey, UPGRADE_COSTS } from '../core/data';
import { paintFor, SaveData, upgradesFor } from '../core/save';

@Component({
  selector: 'app-garage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <button type="button" class="btn ghost" data-testid="back" (click)="back.emit()">‹ BACK</button>
      <h2>GARAGE</h2>
      <div class="credits" data-testid="credits">¤ {{ save().credits }}</div>
    </header>

    <div class="garage-cars">
      @for (c of cars; track c.id) {
        <button type="button" class="car-tab" [class.active]="c.id === save().carId" [attr.data-testid]="'car-' + c.id"
          [attr.aria-pressed]="c.id === save().carId" (click)="select.emit(c.id)">
          <span class="cls">{{ c.cls }}</span>{{ c.name }}
        </button>
      }
    </div>

    <aside class="panel garage-stats">
      <h3>{{ car().name }} <small>CLASS {{ car().cls }}</small></h3>
      @for (row of rows(); track row.key) {
        <div class="stat">
          <div class="stat-head">
            <span>{{ row.label }}</span><b>{{ row.value }}</b>
          </div>
          <div class="bar"><i [style.width.%]="row.value"></i></div>
          <div class="stat-head">
            <span class="pips" [attr.aria-label]="'Upgrade level ' + row.level">
              @for (p of pips; track p) {
                <em [class.on]="p < row.level"></em>
              }
            </span>
            <button type="button" class="btn small" [attr.data-testid]="'upgrade-' + row.key"
              [disabled]="row.cost === null || row.cost > save().credits" (click)="upgrade.emit(row.key)">
              {{ row.cost === null ? 'MAX' : 'UPGRADE ¤' + row.cost }}
            </button>
          </div>
        </div>
      }
      <div class="paints">
        @for (color of car().paints; track $index) {
          <button type="button" [style.background]="color" [class.active]="color === paintColor()"
            [attr.aria-label]="'Paint ' + color" data-testid="paint" (click)="paint.emit(color)"></button>
        }
        <input type="color" aria-label="Custom paint" [value]="paintColor()" (input)="pick($event)" />
      </div>
      <p class="tip">Drag to orbit · scroll to zoom</p>
    </aside>
  `,
})
export class GarageComponent {
  readonly save = input.required<SaveData>();
  readonly back = output<void>();
  readonly select = output<string>();
  readonly paint = output<string>();
  readonly upgrade = output<StatKey>();

  protected readonly cars = CARS;
  protected readonly pips = Array.from({ length: MAX_UPGRADE }, (_, i) => i);
  protected readonly car = computed(() => carById(this.save().carId));
  protected readonly paintColor = computed(() => paintFor(this.save(), this.save().carId));
  protected readonly rows = computed(() => {
    const car = this.car();
    const up = upgradesFor(this.save(), car.id);
    const stats = effectiveStats(car, up);
    return STAT_KEYS.map((key) => ({
      key,
      label: STAT_LABELS[key],
      value: stats[key],
      level: up[key],
      cost: up[key] >= MAX_UPGRADE ? null : UPGRADE_COSTS[up[key]],
    }));
  });

  protected pick(e: Event): void {
    this.paint.emit((e.target as HTMLInputElement).value);
  }
}
