import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TRACKS } from '../core/data';
import { isMapUnlocked, mapProgress, SaveData } from '../core/save';

@Component({
  selector: 'app-map-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <button type="button" class="btn ghost" data-testid="back" (click)="back.emit()">‹ BACK</button>
      <h2>SELECT MAP</h2>
      <div class="credits" data-testid="credits">¤ {{ save().credits }}</div>
    </header>

    @if (newlyUnlockedMap(); as unlockedId) {
      <div class="unlock-banner panel" data-testid="map-unlock-banner" role="status">
        <strong>NEW ENVIRONMENT UNLOCKED!</strong>
        <span>{{ mapName(unlockedId) }} is now open for racing.</span>
      </div>
    }

    <div class="maps-grid">
      @for (t of maps(); track t.id) {
        <button
          type="button"
          class="map-card panel"
          [class]="'map-card panel ' + t.biome"
          [class.celebrate]="newlyUnlockedMap() === t.id"
          [disabled]="!t.unlocked"
          [attr.data-testid]="'map-' + t.id"
          (click)="openMap.emit(t.id)">
          <div class="map-thumb" [attr.data-biome]="t.biome">
            <span class="map-badge">{{ t.subtitle }}</span>
            @if (!t.unlocked) {
              <span class="map-lock">🔒 LOCKED</span>
            } @else if (t.progress.completed === t.progress.total) {
              <span class="map-complete">✓ MASTERED</span>
            }
          </div>
          <div class="map-body">
            <h3>{{ t.name }}</h3>
            <p>{{ t.blurb }}</p>
            <div class="map-progress">
              <div class="stat-head">
                <span>
                  @if (t.unlocked) {
                    Levels Completed
                  } @else {
                    Complete Level 5 of {{ t.prevName }}
                  }
                </span>
                <b>{{ t.progress.completed }}/{{ t.progress.total }}</b>
              </div>
              <div class="bar"><i [style.width.%]="(t.progress.completed / t.progress.total) * 100"></i></div>
            </div>
          </div>
        </button>
      }
    </div>
  `,
})
export class MapSelectComponent {
  readonly save = input.required<SaveData>();
  readonly newlyUnlockedMap = input<string | null>(null);
  readonly back = output<void>();
  readonly openMap = output<string>();

  protected readonly maps = computed(() => {
    const s = this.save();
    return TRACKS.map((t, idx) => ({
      ...t,
      unlocked: isMapUnlocked(s, t.id),
      progress: mapProgress(s, t.id),
      prevName: idx > 0 ? TRACKS[idx - 1].name : '',
    }));
  });

  protected mapName(id: string): string {
    return TRACKS.find((t) => t.id === id)?.name ?? id;
  }
}
