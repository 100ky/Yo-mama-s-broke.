import type { InputCommand } from '../sim/types';

export type TouchAction = 'left' | 'right' | 'gas' | 'brake' | 'drift' | 'item';

export class InputManager {
  private readonly keys = new Set<string>();
  private readonly touch = new Set<TouchAction>();
  private readonly handleKeyDown: (event: KeyboardEvent) => void;
  private readonly handleKeyUp: (event: KeyboardEvent) => void;
  private readonly handleBlur: () => void;

  constructor() {
    this.handleKeyDown = (event: KeyboardEvent) => {
      // Arrows also pick the track in the menu
      const isPicking = event.target instanceof HTMLInputElement;
      if (
        !isPicking &&
        (event.code === 'ArrowUp' ||
          event.code === 'ArrowDown' ||
          event.code === 'ArrowLeft' ||
          event.code === 'ArrowRight' ||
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

  setTouchAction(action: TouchAction, active: boolean): void {
    if (active) {
      this.touch.add(action);
    } else {
      this.touch.delete(action);
    }
  }

  sampleCommand(tick: number): InputCommand {
    const gas =
      this.keys.has('KeyW') ||
      this.keys.has('ArrowUp') ||
      this.touch.has('gas');
    const brake =
      this.keys.has('KeyS') ||
      this.keys.has('ArrowDown') ||
      this.touch.has('brake');
    const left =
      this.keys.has('KeyA') ||
      this.keys.has('ArrowLeft') ||
      this.touch.has('left');
    const right =
      this.keys.has('KeyD') ||
      this.keys.has('ArrowRight') ||
      this.touch.has('right');
    const drift = this.keys.has('Space') || this.touch.has('drift');
    const useItem =
      this.keys.has('KeyE') ||
      this.keys.has('ShiftLeft') ||
      this.touch.has('item');

    return {
      tick,
      throttle: (gas ? 1 : 0) - (brake ? 1 : 0),
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift,
      useItem,
    };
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
