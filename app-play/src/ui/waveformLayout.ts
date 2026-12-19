export const MIN_RANGE_MS = 100;
export const MAX_RANGE_MS = 60_000;
// 32dp grip and the 2dp outline on each side.
export const HANDLE_WIDTH = 36;

// The waveform and timestamps span the entire track. Only the visible grips
// need an inset at the ends, so their size doesn't shift the selected audio.
export function handleCenter(position: number, trackWidth: number): number {
  const radius = Math.min(HANDLE_WIDTH, trackWidth) / 2;
  return Math.max(radius, Math.min(trackWidth - radius, position));
}

export function timeToPosition(milliseconds: number, durationMs: number, trackWidth: number): number {
  if (durationMs <= 0) return 0;
  const clamped = Math.max(0, Math.min(durationMs, milliseconds));
  return clamped / durationMs * trackWidth;
}

export function positionToTime(position: number, durationMs: number, trackWidth: number): number {
  if (durationMs <= 0) return 0;
  const fraction = Math.max(0, Math.min(1, position / Math.max(1, trackWidth)));
  return Math.round(fraction * durationMs);
}

export function dragDeltaToTime(deltaX: number, durationMs: number, trackWidth: number): number {
  return Math.round(deltaX / Math.max(1, trackWidth) * durationMs);
}

export function clampStart(target: number, endMs: number, durationMs: number): number {
  const minimum = Math.min(MIN_RANGE_MS, durationMs);
  const maximum = Math.min(MAX_RANGE_MS, durationMs);
  return Math.max(Math.max(0, endMs - maximum), Math.min(endMs - minimum, target));
}

export function clampEnd(target: number, startMs: number, durationMs: number): number {
  const minimum = Math.min(MIN_RANGE_MS, durationMs);
  const maximum = Math.min(MAX_RANGE_MS, durationMs);
  return Math.max(startMs + minimum, Math.min(Math.min(durationMs, startMs + maximum), target));
}
