import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Action, InputState } from '../core/input';

@Component({
  selector: 'app-touch-controls',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="steer">
      @for (b of steer; track b.action) {
        <button type="button" [attr.data-testid]="'touch-' + b.action" [attr.aria-label]="'Steer ' + b.action"
          (pointerdown)="down($event, b.action)" (pointerup)="up($event, b.action)"
          (pointercancel)="up($event, b.action)" (lostpointercapture)="up($event, b.action)"
          (contextmenu)="$event.preventDefault()">{{ b.label }}</button>
      }
    </div>
    <div class="pedals">
      @for (b of pedals; track b.action) {
        <button type="button" [class]="b.action" [attr.data-testid]="'touch-' + b.action"
          (pointerdown)="down($event, b.action)" (pointerup)="up($event, b.action)"
          (pointercancel)="up($event, b.action)" (lostpointercapture)="up($event, b.action)"
          (contextmenu)="$event.preventDefault()">{{ b.label }}</button>
      }
    </div>
  `,
})
export class TouchControlsComponent {
  readonly controls = input.required<InputState>();
  protected readonly steer: { action: Action; label: string }[] = [
    { action: 'left', label: '◀' },
    { action: 'right', label: '▶' },
  ];
  protected readonly pedals: { action: Action; label: string }[] = [
    { action: 'brake', label: 'DRIFT' },
    { action: 'nitro', label: 'NITRO' },
  ];

  down(e: PointerEvent, action: Action): void {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    this.controls().press(action, `touch${e.pointerId}`);
  }

  up(e: PointerEvent, action: Action): void {
    this.controls().release(action, `touch${e.pointerId}`);
  }
}
