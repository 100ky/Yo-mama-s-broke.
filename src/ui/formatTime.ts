/** 78123 -> "1:18.123", with one decimal "1:18.1". Never rounds up. */
export function formatTime(ms: number, decimals: 1 | 3 = 3): string {
  const whole = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(whole / 60_000);
  const seconds = String(Math.floor(whole / 1000) % 60).padStart(2, '0');
  const fraction = String(whole % 1000).padStart(3, '0');
  return `${minutes}:${seconds}.${fraction.slice(0, decimals)}`;
}

/** 312 -> "+0.312", -45 -> "−0.045" */
export function formatDelta(ms: number): string {
  const seconds = (Math.abs(ms) / 1000).toFixed(3);
  return `${ms < 0 ? '−' : '+'}${seconds}`;
}
