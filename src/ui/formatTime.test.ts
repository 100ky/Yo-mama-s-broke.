import { describe, expect, it } from 'vitest';
import { formatDelta, formatTime } from './formatTime';

describe('formatTime', () => {
  it('pads seconds and milliseconds', () => {
    expect(formatTime(0)).toBe('0:00.000');
    expect(formatTime(9_045)).toBe('0:09.045');
    expect(formatTime(78_123)).toBe('1:18.123');
  });

  it('cuts running time to tenths without rounding up', () => {
    expect(formatTime(59_999.9, 1)).toBe('0:59.9');
  });
});

describe('formatDelta', () => {
  it('always shows the sign', () => {
    expect(formatDelta(312)).toBe('+0.312');
    expect(formatDelta(-45)).toBe('−0.045');
    expect(formatDelta(0)).toBe('+0.000');
  });
});
