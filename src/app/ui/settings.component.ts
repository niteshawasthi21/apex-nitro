import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { Settings } from '../core/save';

@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = settings();
    <div class="form">
      @for (v of volumes; track v.key) {
        <label>
          <span>{{ v.label }}</span>
          <input type="range" min="0" max="1" step="0.05" [value]="s[v.key]" [attr.data-testid]="'vol-' + v.key"
            (input)="set(v.key, +value($event))" />
        </label>
      }
      <label>
        <span>Controls</span>
        <select data-testid="controls" (change)="set('controls', value($event) === 'touchdrive' ? 'touchdrive' : 'manual')">
          <option value="manual" [selected]="s.controls === 'manual'">Manual steering</option>
          <option value="touchdrive" [selected]="s.controls === 'touchdrive'">TouchDrive (tap to change lane)</option>
        </select>
      </label>
      <label>
        <span>Auto-accelerate</span>
        <input type="checkbox" [checked]="s.autoAccelerate" (change)="set('autoAccelerate', checked($event))" />
      </label>
      <label>
        <span>High quality (bloom, shadows)</span>
        <input type="checkbox" data-testid="quality" [checked]="s.quality === 'high'"
          (change)="set('quality', checked($event) ? 'high' : 'low')" />
      </label>
      <label>
        <span>Camera shake</span>
        <input type="checkbox" [checked]="s.cameraShake" (change)="set('cameraShake', checked($event))" />
      </label>
      <p class="tip">A/D or ←/→ steer · S or ↓ brake/drift · W or ↑ throttle · Space nitro (double tap: shockwave) · Esc pause</p>
    </div>
  `,
})
export class SettingsComponent {
  readonly settings = input.required<Settings>();
  readonly changed = output<Settings>();
  protected readonly volumes = [
    { key: 'master', label: 'Master volume' },
    { key: 'sfx', label: 'Effects volume' },
    { key: 'engine', label: 'Engine volume' },
  ] as const;

  protected value(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  protected checked(e: Event): boolean {
    return (e.target as HTMLInputElement).checked;
  }

  protected set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.changed.emit({ ...this.settings(), [key]: value });
  }
}
