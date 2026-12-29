import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { formatTime, levelsForMap, ordinal, RaceEvent, trackById } from '../core/data';
import { isLevelCompleted, isLevelUnlocked, mapProgress, SaveData } from '../core/save';

@Component({
  selector: 'app-level-select',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <button type="button" class="btn ghost" data-testid="back" (click)="back.emit()">‹ MAPS</button>
      <h2>{{ track().name }}</h2>
      <div class="credits">{{ progress().completed }}/{{ progress().total }} LEVELS</div>
    </header>

    <div class="levels-list">
      @for (lv of levels(); track lv.id) {
        <button
          type="button"
          class="level-card panel"
          [class.completed]="lv.completed"
          [class.current]="lv.id === save().currentLevelId"
          [disabled]="!lv.unlocked"
          [attr.data-testid]="'level-' + lv.id"
          (click)="startLevel.emit(lv.event)">
          <div class="level-num">
            <span>LVL {{ lv.level }}</span>
          </div>
          <div class="level-info">
            <h3>{{ lv.name }}</h3>
            <span>{{ lv.laps }} {{ lv.laps > 1 ? 'laps' : 'lap' }} · {{ lv.rivals }} rivals · ¤ {{ lv.reward }}</span>
          </div>
          <div class="level-meta">
            @if (!lv.unlocked) {
              <span class="medal">🔒 Complete Level {{ lv.level - 1 }}</span>
            } @else if (lv.completed) {
              <span class="medal">✓ {{ ordinal(lv.medal!) }} · {{ formatTime(lv.bestTime!) }} · REPLAY</span>
            } @else if (lv.medal) {
              <span class="medal">Best: {{ ordinal(lv.medal) }} (Top 3 to clear)</span>
            } @else {
              <span class="medal">READY TO RACE</span>
            }
          </div>
        </button>
      }
    </div>
  `,
})
export class LevelSelectComponent {
  readonly save = input.required<SaveData>();
  readonly mapId = input.required<string>();
  readonly back = output<void>();
  readonly startLevel = output<RaceEvent>();

  protected readonly ordinal = ordinal;
  protected readonly formatTime = formatTime;
  protected readonly track = computed(() => trackById(this.mapId()));
  protected readonly progress = computed(() => mapProgress(this.save(), this.mapId()));
  protected readonly levels = computed(() => {
    const s = this.save();
    return levelsForMap(this.mapId()).map((event) => ({
      event,
      id: event.id,
      level: event.level,
      name: event.name,
      laps: event.laps,
      rivals: event.rivals,
      reward: event.reward,
      unlocked: isLevelUnlocked(s, event.id),
      completed: isLevelCompleted(s, event.id),
      medal: s.medals[event.id],
      bestTime: s.bestTimes[event.id],
    }));
  });
}
