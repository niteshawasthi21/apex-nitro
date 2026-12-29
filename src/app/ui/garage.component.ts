import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import {
  BODYKIT_OPTIONS,
  CARS,
  CarCosmetics,
  carById,
  CosmeticOption,
  DECAL_OPTIONS,
  effectiveStats,
  EQUIPMENT_CATEGORIES,
  EquipmentCategory,
  equipmentById,
  equipmentForCategory,
  EquipmentItem,
  isEquipmentCompatible,
  RIM_OPTIONS,
  SPOILER_OPTIONS,
  STAT_KEYS,
  STAT_LABELS,
  UNDERGLOW_OPTIONS,
} from '../core/data';
import {
  cosmeticsFor,
  equippedFor,
  isCarUnlocked,
  isCosmeticOwned,
  ownedEquipmentFor,
  paintFor,
  SaveData,
} from '../core/save';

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
        @let unlocked = isUnlocked(c.id);
        <button
          type="button"
          class="car-tab"
          [class.active]="c.id === previewId()"
          [class.locked]="!unlocked"
          [attr.data-testid]="'car-' + c.id"
          [attr.aria-pressed]="c.id === previewId()"
          (click)="choose(c.id)">
          <span class="cls">{{ c.cls }}</span>{{ c.name }}
          @if (!unlocked) {
            <span class="lock-pill">🔒 ¤{{ c.unlockCost }}</span>
          }
        </button>
      }
    </div>

    <aside class="panel garage-stats">
      <h3>
        {{ car().name }} <small>CLASS {{ car().cls }}</small>
      </h3>

      @if (!carUnlocked()) {
        <p class="status-line locked-text">🔒 Unlock this car to install equipment or customize visuals.</p>
        <div class="car-actions">
          <button
            type="button"
            class="btn primary"
            data-testid="buy-car"
            [disabled]="save().credits < car().unlockCost"
            (click)="buy.emit(car().id)">
            UNLOCK CAR · ¤ {{ car().unlockCost }}
          </button>
        </div>
      }

      <div class="garage-tabs">
        <button
          type="button"
          class="tab-btn"
          [class.active]="tab() === 'performance'"
          data-testid="tab-performance"
          (click)="tab.set('performance')">
          PERFORMANCE
        </button>
        <button
          type="button"
          class="tab-btn"
          [class.active]="tab() === 'visuals'"
          data-testid="tab-visuals"
          (click)="tab.set('visuals')">
          VISUALS
        </button>
      </div>

      @if (tab() === 'performance') {
        <div class="stats-compact">
          @for (row of statRows(); track row.key) {
            <div class="stat">
              <div class="stat-head">
                <span>{{ row.label }}</span>
                <b>
                  {{ row.value }}
                  @if (row.delta > 0) {
                    <em class="delta-up">+{{ row.delta }}</em>
                  } @else if (row.delta < 0) {
                    <em class="delta-down">{{ row.delta }}</em>
                  }
                </b>
              </div>
              <div class="bar compare-bar">
                <i [style.width.%]="row.value"></i>
                @if (row.delta > 0) {
                  <u [style.left.%]="row.value" [style.width.%]="Math.min(100 - row.value, row.delta)"></u>
                }
              </div>
            </div>
          }
        </div>

        <div class="cat-grid">
          @for (cat of categories; track cat.key) {
            <button
              type="button"
              class="cat-pill"
              [class.active]="activeCategory() === cat.key"
              [class.has-equip]="!!equipped()[cat.key]"
              [attr.data-testid]="'cat-' + cat.key"
              (click)="selectCategory(cat.key)">
              {{ cat.label }}
            </button>
          }
        </div>

        <div class="equip-list">
          @for (item of categoryItems(); track item.id) {
            @let owned = isOwned(item.id);
            @let isEq = equipped()[item.category] === item.id;
            @let compat = isCompatible(item);
            <div
              class="equip-card"
              [class.equipped]="isEq"
              [attr.data-testid]="'equip-card-' + item.id"
              (mouseenter)="hoveredItemId.set(item.id)"
              (mouseleave)="hoveredItemId.set(null)">
              <div class="equip-head">
                <span class="tier-badge" [attr.data-tier]="item.tier">{{ item.tier }}</span>
                <b>{{ item.name }}</b>
              </div>
              <p class="equip-desc">{{ item.description }}</p>
              <div class="equip-foot">
                <span class="equip-bonus">{{ formatBonuses(item) }}</span>
                @if (!carUnlocked() || !compat) {
                  <span class="equip-lock">{{ !compat ? 'INCOMPATIBLE' : 'CAR LOCKED' }}</span>
                } @else if (isEq) {
                  <button
                    type="button"
                    class="btn small"
                    [attr.data-testid]="'unequip-' + item.id"
                    (click)="unequipEquipment.emit(item.category)">
                    UNEQUIP
                  </button>
                } @else if (owned) {
                  <button
                    type="button"
                    class="btn small primary"
                    [attr.data-testid]="'equip-' + item.id"
                    (click)="equipEquipment.emit(item.id)">
                    EQUIP
                  </button>
                } @else {
                  <button
                    type="button"
                    class="btn small"
                    [attr.data-testid]="'buy-equip-' + item.id"
                    [disabled]="save().credits < item.price"
                    (click)="buyEquipment.emit(item.id)">
                    BUY ¤{{ item.price }}
                  </button>
                }
              </div>
            </div>
          }
        </div>
      } @else {
        <div class="visuals-section">
          <div class="vis-group">
            <span class="vis-label">Paint Color</span>
            <div class="paints">
              @for (color of car().paints; track $index) {
                <button
                  type="button"
                  [style.background]="color"
                  [class.active]="color === paintColor()"
                  [disabled]="!carUnlocked()"
                  [attr.aria-label]="'Paint ' + color"
                  data-testid="paint"
                  (click)="paint.emit(color)"></button>
              }
              <input type="color" aria-label="Custom paint" [disabled]="!carUnlocked()" [value]="paintColor()" (input)="pick($event)" />
            </div>
          </div>

          @for (group of cosmeticGroups; track group.kind) {
            <div class="vis-group">
              <span class="vis-label">{{ group.label }}</span>
              <div class="cosmetic-row">
                @for (opt of group.options; track opt.id) {
                  @let active = cosmetics()[group.kind] === opt.id;
                  @let owned = cosmeticOwned(group.kind, opt.id);
                  <button
                    type="button"
                    class="cos-btn"
                    [class.active]="active"
                    [disabled]="!carUnlocked() || (!owned && save().credits < opt.price)"
                    [attr.data-testid]="'cosmetic-' + group.kind + '-' + opt.id"
                    (click)="cosmeticSelect.emit({ kind: group.kind, value: opt.id, price: opt.price })">
                    @if (opt.swatch) {
                      <i class="swatch" [style.background]="opt.swatch"></i>
                    }
                    <span>{{ opt.label }}</span>
                    @if (!owned) {
                      <small>¤{{ opt.price }}</small>
                    }
                  </button>
                }
              </div>
            </div>
          }
        </div>
      }

      <p class="tip">Drag to orbit · scroll to zoom</p>
    </aside>
  `,
})
export class GarageComponent {
  readonly save = input.required<SaveData>();
  readonly back = output<void>();
  readonly preview = output<string>();
  readonly select = output<string>();
  readonly buy = output<string>();
  readonly paint = output<string>();
  readonly buyEquipment = output<string>();
  readonly equipEquipment = output<string>();
  readonly unequipEquipment = output<EquipmentCategory>();
  readonly cosmeticSelect = output<{ kind: keyof CarCosmetics; value: string; price: number }>();

  protected readonly Math = Math;
  protected readonly cars = CARS;
  protected readonly categories = EQUIPMENT_CATEGORIES;
  protected readonly tab = signal<'performance' | 'visuals'>('performance');
  protected readonly activeCategory = signal<EquipmentCategory>('engine');
  protected readonly hoveredItemId = signal<string | null>(null);

  private readonly focusedId = signal<string | null>(null);
  protected readonly previewId = computed(() => this.focusedId() ?? this.save().carId);
  protected readonly car = computed(() => carById(this.previewId()));
  protected readonly carUnlocked = computed(() => isCarUnlocked(this.save(), this.previewId()));
  protected readonly paintColor = computed(() => paintFor(this.save(), this.previewId()));
  protected readonly equipped = computed(() => equippedFor(this.save(), this.previewId()));
  protected readonly cosmetics = computed(() => cosmeticsFor(this.save(), this.previewId()));
  protected readonly categoryItems = computed(() => equipmentForCategory(this.activeCategory()));

  protected readonly cosmeticGroups: {
    kind: keyof CarCosmetics;
    label: string;
    options: CosmeticOption[];
  }[] = [
    { kind: 'rims', label: 'Wheels & Rims', options: RIM_OPTIONS },
    { kind: 'spoiler', label: 'Spoiler', options: SPOILER_OPTIONS },
    { kind: 'bodyKit', label: 'Body Kit', options: BODYKIT_OPTIONS },
    { kind: 'decal', label: 'Decals', options: DECAL_OPTIONS },
    { kind: 'underglow', label: 'Neon Underglow', options: UNDERGLOW_OPTIONS },
  ];

  protected readonly statRows = computed(() => {
    const car = this.car();
    const eq = this.equipped();
    const current = effectiveStats(car, eq);
    const hoverId = this.hoveredItemId();
    const hoverItem = hoverId ? equipmentById(hoverId) : undefined;
    const after = hoverItem ? effectiveStats(car, { ...eq, [hoverItem.category]: hoverItem.id }) : current;

    return STAT_KEYS.map((key) => ({
      key,
      label: STAT_LABELS[key],
      value: current[key],
      delta: after[key] - current[key],
    }));
  });

  protected isUnlocked(carId: string): boolean {
    return isCarUnlocked(this.save(), carId);
  }

  protected isOwned(itemId: string): boolean {
    return ownedEquipmentFor(this.save(), this.previewId()).includes(itemId);
  }

  protected isCompatible(item: EquipmentItem): boolean {
    return isEquipmentCompatible(this.car(), item);
  }

  protected cosmeticOwned(kind: keyof CarCosmetics, value: string): boolean {
    return isCosmeticOwned(this.save(), this.previewId(), kind, value);
  }

  protected selectCategory(cat: EquipmentCategory): void {
    this.activeCategory.set(cat);
    this.hoveredItemId.set(null);
  }

  protected formatBonuses(item: EquipmentItem): string {
    const parts = STAT_KEYS.filter((k) => item.stats[k]).map((k) => `+${item.stats[k]} ${STAT_LABELS[k]}`);
    if (item.modifiers?.landingStability) parts.push(`+${Math.round(item.modifiers.landingStability * 100)}% Landing`);
    if (item.modifiers?.impactShield) parts.push(`+${Math.round(item.modifiers.impactShield * 100)}% Shield`);
    return parts.join(' · ');
  }

  protected choose(carId: string): void {
    this.focusedId.set(carId);
    this.hoveredItemId.set(null);
    if (isCarUnlocked(this.save(), carId)) this.select.emit(carId);
    else this.preview.emit(carId);
  }

  protected pick(e: Event): void {
    this.paint.emit((e.target as HTMLInputElement).value);
  }
}
