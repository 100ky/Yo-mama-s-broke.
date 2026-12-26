import type { InputCommand } from '../sim/types';
import {
  CONTROL_ACTIONS,
  DEFAULT_KEY_BINDINGS,
  type KeyBindings,
  type PlayerKeyBindings,
} from './keyBindings';

export type TouchAction = 'left' | 'right' | 'gas' | 'brake' | 'drift' | 'item';

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly touch = new Set<TouchAction>();
  private readonly boundKeys = new Set<string>();
  private bindings: PlayerKeyBindings = DEFAULT_KEY_BINDINGS;
  private readonly handleKeyDown: (event: KeyboardEvent) => void;
  private readonly handleKeyUp: (event: KeyboardEvent) => void;
  private readonly handleBlur: () => void;

  constructor() {
    this.rebuildBoundKeys();

    this.handleKeyDown = (event: KeyboardEvent) => {
      // Arrows also pick the track in the menu
      const isInteractive =
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLButtonElement;
      if (
        !isInteractive &&
        (this.boundKeys.has(event.code) ||
          event.code.startsWith('Arrow') ||
          event.code === 'Space')
      ) {
        event.preventDefault();
      }
      this.keys.add(event.code);
    };

    this.handleKeyUp = (event: KeyboardEvent) => {
      this.keys.delete(event.code);
    };

    this.handleBlur = () => {
      this.reset();
    };

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  setBindings(bindings: PlayerKeyBindings): void {
    if (this.bindings === bindings) return;
    this.bindings = bindings;
    this.rebuildBoundKeys();
  }

  private rebuildBoundKeys(): void {
    this.boundKeys.clear();
    for (const player of this.bindings) {
      for (const { action } of CONTROL_ACTIONS) {
        this.boundKeys.add(player[action]);
      }
    }
  }

  setTouchAction(action: TouchAction, active: boolean): void {
    if (active) {
      this.touch.add(action);
    } else {
      this.touch.delete(action);
    }
  }

  sampleCommand(
    tick: number,
    bindings: KeyBindings = this.bindings[0],
    includeTouch = true,
  ): InputCommand {
    const gas =
      this.keys.has(bindings.gas) || (includeTouch && this.touch.has('gas'));
    const brake =
      this.keys.has(bindings.brake) ||
      (includeTouch && this.touch.has('brake'));
    const left =
      this.keys.has(bindings.left) || (includeTouch && this.touch.has('left'));
    const right =
      this.keys.has(bindings.right) ||
      (includeTouch && this.touch.has('right'));
    const drift =
      this.keys.has(bindings.drift) ||
      (includeTouch && this.touch.has('drift'));
    const useItem =
      this.keys.has(bindings.item) || (includeTouch && this.touch.has('item'));

    return {
      tick,
      throttle: (gas ? 1 : 0) - (brake ? 1 : 0),
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift,
      useItem,
    };
  }

  sampleCommands(tick: number, playerCount: 1 | 2): readonly InputCommand[] {
    if (playerCount === 1) {
      return [this.sampleCommand(tick, this.bindings[0], true)];
    }
    return [
      this.sampleCommand(tick, this.bindings[0], true),
      this.sampleCommand(tick, this.bindings[1], false),
    ];
  }

  reset(): void {
    this.keys.clear();
    this.touch.clear();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.reset();
  }
}
