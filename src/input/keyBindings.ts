export type ControlAction =
  'gas' | 'brake' | 'left' | 'right' | 'drift' | 'item';
export type KeyBindings = Readonly<Record<ControlAction, string>>;
export type PlayerId = 1 | 2;
export type PlayerKeyBindings = readonly [p1: KeyBindings, p2: KeyBindings];

export const CONTROL_ACTIONS: readonly {
  action: ControlAction;
  label: string;
}[] = [
  { action: 'gas', label: 'Plyn' },
  { action: 'brake', label: 'Brzda' },
  { action: 'left', label: 'Vlevo' },
  { action: 'right', label: 'Vpravo' },
  { action: 'drift', label: 'Smyk' },
  { action: 'item', label: 'Zbraň' },
];

export const DEFAULT_KEY_BINDINGS: PlayerKeyBindings = [
  {
    gas: 'ArrowUp',
    brake: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    drift: 'ShiftRight',
    item: 'Enter',
  },
  {
    gas: 'KeyW',
    brake: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    drift: 'Space',
    item: 'KeyE',
  },
];

const SPECIAL_KEY_LABELS: Readonly<Record<string, string>> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Space: 'Mezerník',
  ShiftLeft: 'L. Shift',
  ShiftRight: 'P. Shift',
  ControlLeft: 'L. Ctrl',
  ControlRight: 'P. Ctrl',
  AltLeft: 'L. Alt',
  AltRight: 'P. Alt',
  Enter: 'Enter',
  NumpadEnter: 'Num Enter',
  Backspace: 'Backspace',
  Tab: 'Tab',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backquote: '`',
};

/** Rebinds one action; if the key is already used elsewhere, swaps the two slots. */
export function bindKey(
  bindings: PlayerKeyBindings,
  player: PlayerId,
  action: ControlAction,
  code: string,
): PlayerKeyBindings {
  if (!code || code === 'Escape') return bindings;
  const targetIndex = player - 1;
  const previousCode = bindings[targetIndex][action];
  if (previousCode === code) return bindings;

  const next: [
    { [K in ControlAction]: string },
    { [K in ControlAction]: string },
  ] = [{ ...bindings[0] }, { ...bindings[1] }];
  for (const p of [0, 1] as const) {
    for (const { action: otherAction } of CONTROL_ACTIONS) {
      if (next[p][otherAction] === code) {
        next[p][otherAction] = previousCode;
      }
    }
  }
  next[targetIndex][action] = code;
  return [next[0], next[1]];
}

const FALLBACK_ITEM_KEYS = ['Enter', 'KeyE', 'KeyQ', 'ShiftLeft', 'KeyF'];

function readPlayerBindings(
  raw: unknown,
  defaultItem: string,
  usedElsewhere: Set<string>,
): KeyBindings | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const parsed: Partial<Record<ControlAction, string>> = {};
  for (const { action } of CONTROL_ACTIONS) {
    const value = record[action];
    if (action === 'item' && value === undefined) {
      const candidate = [defaultItem, ...FALLBACK_ITEM_KEYS].find(
        (key) =>
          !usedElsewhere.has(key) && !Object.values(parsed).includes(key),
      );
      if (!candidate) return null;
      parsed.item = candidate;
      continue;
    }
    if (typeof value !== 'string' || value.length === 0 || value === 'Escape') {
      return null;
    }
    parsed[action] = value;
  }
  return parsed as KeyBindings;
}

/** Validates persisted keybindings; migrates legacy 5-key saves automatically. */
export function sanitizeKeyBindings(
  raw: unknown,
): PlayerKeyBindings | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const used = new Set<string>();
  const collectUsed = (obj: unknown) => {
    if (typeof obj !== 'object' || obj === null) return;
    for (const v of Object.values(obj as Record<string, unknown>)) {
      if (typeof v === 'string' && v.length > 0 && v !== 'Escape') used.add(v);
    }
  };
  collectUsed(raw[0]);
  collectUsed(raw[1]);

  const p1 = readPlayerBindings(raw[0], DEFAULT_KEY_BINDINGS[0].item, used);
  if (!p1) return undefined;
  used.add(p1.item);
  const p2 = readPlayerBindings(raw[1], DEFAULT_KEY_BINDINGS[1].item, used);
  if (!p2) return undefined;

  const seen = new Set<string>();
  for (const binding of [p1, p2]) {
    for (const { action } of CONTROL_ACTIONS) {
      const code = binding[action];
      if (seen.has(code)) return undefined;
      seen.add(code);
    }
  }
  return [p1, p2];
}

export function formatKeyCode(code: string): string {
  const special = SPECIAL_KEY_LABELS[code];
  if (special) return special;
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code.startsWith('Numpad') && code.length > 6) {
    return `Num ${code.slice(6)}`;
  }
  return code;
}

export function formatBindingsHint(bindings: KeyBindings): string {
  const isArrows =
    bindings.gas === 'ArrowUp' &&
    bindings.brake === 'ArrowDown' &&
    bindings.left === 'ArrowLeft' &&
    bindings.right === 'ArrowRight';
  const isWasd =
    bindings.gas === 'KeyW' &&
    bindings.brake === 'KeyS' &&
    bindings.left === 'KeyA' &&
    bindings.right === 'KeyD';
  const move = isArrows
    ? 'Šipky'
    : isWasd
      ? 'WASD'
      : `${formatKeyCode(bindings.gas)}/${formatKeyCode(bindings.left)}/${formatKeyCode(bindings.brake)}/${formatKeyCode(bindings.right)}`;
  return `${move} · ${formatKeyCode(bindings.drift)} smyk · ${formatKeyCode(bindings.item)} zbraň`;
}
