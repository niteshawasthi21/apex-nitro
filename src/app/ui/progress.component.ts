import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { CARS, EVENTS, formatTime, levelsForMap, ordinal, TRACKS } from '../core/data';
import { isLevelCompleted, isMapUnlocked, mapProgress, SaveData } from '../core/save';

@Component({
  selector: 'app-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <button type="button" class="btn ghost" data-testid="back" (click)="back.emit()">‹ BACK</button>
      <h2>PLAYER PROGRESS</h2>
      <div class="credits">¤ {{ save().credits }}</div>
    </header>

    <div class="progress-wrap">
      <div class="panel progress-summary">
        <div>
          <span>Campaign</span>
          <b>{{ save().completedLevels.length }} / {{ totalLevels }} Levels</b>
        </div>
        <div>
          <span>Maps Unlocked</span>
          <b>{{ save().unlockedMaps.length }} / {{ totalMaps }}</b>
        </div>
        <div>
          <span>Cars Owned</span>
          <b>{{ save().unlockedCars.length }} / {{ totalCars }}</b>
        </div>
        <div>
          <span>Wins / KDs</span>
          <b>{{ save().wins }} / {{ save().knockdowns }}</b>
        </div>
      </div>

      <div class="progress-maps">
        @for (m of mapRows(); track m.id) {
          <div class="panel progress-map">
            <div class="stat-head">
              <h3>{{ m.name }}</h3>
              <span>{{ m.unlocked ? m.progress.completed + '/' + m.progress.total + ' Cleared' : '🔒 Locked' }}</span>
            </div>
            <div class="bar"><i [style.width.%]="(m.progress.completed / m.progress.total) * 100"></i></div>
            <div class="progress-levels">
              @for (lv of m.levels; track lv.id) {
                <div class="progress-lv" [class.done]="lv.done">
                  <span>L{{ lv.level }} {{ lv.name }}</span>
                  <b>{{ lv.bestTime ? ordinal(lv.medal!) + ' · ' + formatTime(lv.bestTime) : '—' }}</b>
                </div>
              }
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class ProgressComponent {
  readonly save = input.required<SaveData>();
  readonly back = output<void>();

  protected readonly totalLevels = EVENTS.length;
  protected readonly totalMaps = TRACKS.length;
  protected readonly totalCars = CARS.length;
  protected readonly ordinal = ordinal;
  protected readonly formatTime = formatTime;

  protected readonly mapRows = computed(() => {
    const s = this.save();
    return TRACKS.map((t) => ({
      id: t.id,
      name: t.name,
      unlocked: isMapUnlocked(s, t.id),
      progress: mapProgress(s, t.id),
      levels: levelsForMap(t.id).map((ev) => ({
        id: ev.id,
        level: ev.level,
        name: ev.name,
        done: isLevelCompleted(s, ev.id),
        medal: s.medals[ev.id],
        bestTime: s.bestTimes[ev.id],
      })),
    }));
  });
}
