import { describe, expect, it } from 'vitest';
import {
  bindKey,
  DEFAULT_KEY_BINDINGS,
  formatBindingsHint,
  formatKeyCode,
  sanitizeKeyBindings,
} from './keyBindings';

describe('keyBindings', () => {
  it('defaults player 1 to arrows + Enter and player 2 to WASD + E', () => {
    expect(DEFAULT_KEY_BINDINGS[0]).toEqual({
      gas: 'ArrowUp',
      brake: 'ArrowDown',
      left: 'ArrowLeft',
      right: 'ArrowRight',
      drift: 'ShiftRight',
      item: 'Enter',
    });
    expect(DEFAULT_KEY_BINDINGS[1]).toEqual({
      gas: 'KeyW',
      brake: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      drift: 'Space',
      item: 'KeyE',
    });
  });

  it('swaps conflicting keys so every action keeps a unique key', () => {
    const swapped = bindKey(DEFAULT_KEY_BINDINGS, 1, 'gas', 'KeyW');
    expect(swapped[0].gas).toBe('KeyW');
    expect(swapped[1].gas).toBe('ArrowUp');
    expect(sanitizeKeyBindings(swapped)).toEqual(swapped);
  });

  it('ignores Escape and empty codes when rebinding', () => {
    expect(bindKey(DEFAULT_KEY_BINDINGS, 1, 'gas', 'Escape')).toBe(
      DEFAULT_KEY_BINDINGS,
    );
    expect(bindKey(DEFAULT_KEY_BINDINGS, 1, 'gas', '')).toBe(
      DEFAULT_KEY_BINDINGS,
    );
  });

  it('validates persisted bindings and migrates legacy 5-key saves', () => {
    expect(sanitizeKeyBindings(DEFAULT_KEY_BINDINGS)).toEqual(
      DEFAULT_KEY_BINDINGS,
    );
    expect(
      sanitizeKeyBindings([
        {
          gas: 'ArrowUp',
          brake: 'ArrowDown',
          left: 'ArrowLeft',
          right: 'ArrowRight',
          drift: 'ShiftRight',
        },
        {
          gas: 'KeyW',
          brake: 'KeyS',
          left: 'KeyA',
          right: 'KeyD',
          drift: 'Space',
        },
      ]),
    ).toEqual(DEFAULT_KEY_BINDINGS);
    expect(sanitizeKeyBindings(null)).toBeUndefined();
    expect(sanitizeKeyBindings([DEFAULT_KEY_BINDINGS[0]])).toBeUndefined();
    expect(
      sanitizeKeyBindings([
        { ...DEFAULT_KEY_BINDINGS[0], gas: 'KeyW' },
        DEFAULT_KEY_BINDINGS[1],
      ]),
    ).toBeUndefined();
    expect(
      sanitizeKeyBindings([
        { ...DEFAULT_KEY_BINDINGS[0], gas: 'Escape' },
        DEFAULT_KEY_BINDINGS[1],
      ]),
    ).toBeUndefined();
  });

  it('formats Czech key labels and compact HUD hints', () => {
    expect(formatKeyCode('ArrowUp')).toBe('↑');
    expect(formatKeyCode('Space')).toBe('Mezerník');
    expect(formatKeyCode('ShiftRight')).toBe('P. Shift');
    expect(formatKeyCode('KeyW')).toBe('W');
    expect(formatKeyCode('Numpad8')).toBe('Num 8');
    expect(formatBindingsHint(DEFAULT_KEY_BINDINGS[0])).toBe(
      'Šipky · P. Shift smyk · Enter zbraň',
    );
    expect(formatBindingsHint(DEFAULT_KEY_BINDINGS[1])).toBe(
      'WASD · Mezerník smyk · E zbraň',
    );
    expect(
      formatBindingsHint({
        gas: 'KeyI',
        brake: 'KeyK',
        left: 'KeyJ',
        right: 'KeyL',
        drift: 'KeyM',
        item: 'KeyU',
      }),
    ).toBe('I/J/K/L · M smyk · U zbraň');
  });
});
