import { isPro } from './entitlements.ts';

export const FREE_LIMITS = Object.freeze({ padPlacements: 50, boards: 3, librarySounds: 100 });

export interface Usage {
  padPlacements: number;
  boards: number;
  librarySounds: number;
}

export type QuotaKind = keyof Usage | 'advancedPlayback';

export class QuotaExceededError extends Error {
  readonly kind: QuotaKind;
  readonly current: number;
  readonly next: number;
  readonly limit: number | null;

  constructor(kind: QuotaKind, current: number, next: number, limit: number | null) {
    super(kind === 'advancedPlayback' ? 'Advanced playback settings require Stimmyz Pro.' : `Free ${kind} limit is ${limit}.`);
    this.name = 'QuotaExceededError';
    this.kind = kind;
    this.current = current;
    this.next = next;
    this.limit = limit;
  }
}

/** Enforce only net-new creation/placement. Existing or over-limit state can be edited and removed. */
export function assertNetNewCapacity(kind: QuotaKind, current: number, next: number): void {
  if (!Number.isFinite(current) || !Number.isFinite(next) || current < 0 || next < 0) {
    throw new RangeError('Quota counts must be finite, non-negative numbers.');
  }
  if (isPro()) return;
  if (kind === 'advancedPlayback') {
    if (next > current) throw new QuotaExceededError(kind, current, next, null);
    return;
  }
  const limit = FREE_LIMITS[kind];
  if (next > current && next > limit) throw new QuotaExceededError(kind, current, next, limit);
}

export interface PlaybackPreference { gain: number; repeat: 'once' | 'loop' | 'three' }
const FREE_PLAYBACK: Readonly<PlaybackPreference> = Object.freeze({ gain: 1, repeat: 'once' });

/** Preserve stored Pro settings; apply ordinary playback whenever entitlement is not confirmed. */
export function getEffectivePlaybackPreference(stored: PlaybackPreference): PlaybackPreference {
  return isPro() ? { gain: stored.gain, repeat: stored.repeat } : { ...FREE_PLAYBACK };
}

