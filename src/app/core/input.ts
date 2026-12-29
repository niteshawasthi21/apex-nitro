/** Merges keyboard and touch into one state. Presses are latched so no tap is lost between sim steps. */
export type Action = 'left' | 'right' | 'brake' | 'throttle' | 'nitro';

const KEYS: Record<string, Action> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowUp: 'throttle',
  KeyW: 'throttle',
  Space: 'nitro',
};

export class InputState {
  private readonly sources = new Map<Action, Set<string>>();
  private readonly presses = new Set<Action>();
  onPause?: () => void;
  enabled = false;

  press(action: Action, source: string): void {
    let set = this.sources.get(action);
    if (!set) this.sources.set(action, (set = new Set()));
    if (set.size === 0) this.presses.add(action);
    set.add(source);
  }

  release(action: Action, source: string): void {
    this.sources.get(action)?.delete(source);
  }

  held(action: Action): boolean {
    return (this.sources.get(action)?.size ?? 0) > 0;
  }

  /** True once per physical press. */
  consume(action: Action): boolean {
    return this.presses.delete(action);
  }

  clear(): void {
    this.sources.clear();
    this.presses.clear();
  }

  attach(): () => void {
    const down = (e: KeyboardEvent) => {
      // pause is reported even while driving input is off, so the same key can resume
      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (!e.repeat) this.onPause?.();
        return;
      }
      if (!this.enabled) return;
      const action = KEYS[e.code];
      if (!action) return;
      e.preventDefault(); // stops Space from clicking a focused button
      if (!e.repeat) this.press(action, e.code);
    };
    const up = (e: KeyboardEvent) => {
      const action = KEYS[e.code];
      if (action) this.release(action, e.code);
    };
    const blur = () => this.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }
}
