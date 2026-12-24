import { ACTIONS, type Action, type Bindings } from '../core/settings';

/** Keyboard state for play. Held keys are forgotten whenever play is interrupted, so nobody keeps walking. */
export class Keys {
  private readonly down = new Set<string>();
  private readonly fresh = new Set<string>();

  constructor(private readonly bindings: () => Bindings) {
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('blur', this.clear);
    document.addEventListener('visibilitychange', this.clear);
  }
  private onDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Quote', 'Slash'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    this.down.add(e.code);
    this.fresh.add(e.code);
  };
  private onUp = (e: KeyboardEvent): void => {
    // Releasing Cmd on a Mac swallows the key-up of anything held with it.
    if (e.key === 'Meta') this.down.clear(); else this.down.delete(e.code);
  };
  clear = (): void => { this.down.clear(); this.fresh.clear(); };
  held(a: Action): boolean { return this.bindings()[a].some((c) => this.down.has(c)); }
  /** Went down since the last endFrame(). */
  pressed(a: Action): boolean { return this.bindings()[a].some((c) => this.fresh.has(c)); }
  endFrame(): void { this.fresh.clear(); }
  any(): boolean { return ACTIONS.some((a) => this.held(a)); }
}
