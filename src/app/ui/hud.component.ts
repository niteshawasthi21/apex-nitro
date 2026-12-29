import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { formatTime, ordinal } from '../core/data';
import type { HudSnapshot, PopupKind } from '../game/engine';

export interface Popup {
  id: number;
  text: string;
  kind: PopupKind;
}

const SEGMENTS = Array.from({ length: 20 }, (_, i) => i);

@Component({
  selector: 'app-hud',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let h = data();
    <div class="hud-tl panel">
      <div class="pos" data-testid="position">{{ place() }}<small>/ {{ h.total }}</small></div>
      <div class="sub">
        LAP <b>{{ h.lap }}/{{ h.laps }}</b> · <b data-testid="progress">{{ h.progress }}%</b>
      </div>
      <div class="bar"><i [style.width.%]="h.progress"></i></div>
    </div>

    <div class="hud-tr">
      <button class="icon-btn" type="button" data-testid="pause" aria-label="Pause" (click)="pause.emit()">❚❚</button>
      <div class="panel board">
        <div class="clock" data-testid="clock">{{ time() }}</div>
        @if (h.penaltyTime > 0) {
          <div class="score" style="color: #ff3d71">+{{ h.penaltyTime.toFixed(1) }}s PENALTY</div>
        }
        @for (row of h.board; track row.name) {
          <div class="row" [class.you]="row.you">
            <span>{{ row.name }}</span>
            <span>{{ row.you ? '—' : (row.gap > 0 ? '+' : '') + row.gap.toFixed(1) + 's' }}</span>
          </div>
        }
        <div class="score">SCORE {{ h.score }}</div>
      </div>
    </div>

    @if (h.shortcut) {
      <div class="hint">{{ h.shortcut < 0 ? '◀ SHORTCUT' : 'SHORTCUT ▶' }}</div>
    }

    <div class="popups">
      @for (p of popups(); track p.id) {
        <div class="popup" [class]="'popup ' + p.kind">{{ p.text }}</div>
      }
      @if (h.drifting) {
        <div class="popup info live">DRIFTING</div>
      }
      @if (h.airborne) {
        <div class="popup nitro live">AIRBORNE · tap drift to spin</div>
      }
    </div>

    @if (h.countdown) {
      <div class="countdown" data-testid="countdown">{{ h.countdown }}</div>
    }

    <div class="speedo" [class.shock]="h.nitroMode === 'shockwave'">
      <div class="speed"><b data-testid="speed">{{ h.speedKmh }}</b><span>KM/H</span></div>
      <div class="nitro" data-testid="nitro" [attr.data-mode]="h.nitroMode" [attr.data-level]="level()">
        @for (i of segments; track i) {
          <i [class.on]="i < level()"></i>
        }
      </div>
      <div class="nitro-label">
        @if (h.nitroMode === 'shockwave') {
          SHOCKWAVE ACTIVE
        } @else if (h.nitro >= 0.995) {
          TAP FOR SHOCKWAVE
        } @else if (h.nitroMode === 'boost') {
          NITRO · double tap for shockwave
        } @else {
          NITRO
        }
      </div>
    </div>
  `,
})
export class HudComponent {
  readonly data = input.required<HudSnapshot>();
  readonly popups = input<Popup[]>([]);
  readonly pause = output<void>();
  protected readonly segments = SEGMENTS;
  protected readonly place = computed(() => ordinal(this.data().position));
  protected readonly time = computed(() => formatTime(this.data().time));
  protected readonly level = computed(() => Math.round(this.data().nitro * SEGMENTS.length));
}
