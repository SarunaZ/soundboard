import { isPro } from './entitlements.ts';
import type { Board } from '../data/boardModel.ts';

export const FREE_LIMITS = Object.freeze({ padsPerBoard: 24, boards: 3, librarySounds: 100 });

export interface Usage {
  boards: number;
  librarySounds: number;
  placementsByBoard: Record<string, number>;
}

export type QuotaKind = 'padsPerBoard' | 'boards' | 'librarySounds' | 'advancedPlayback';

export class QuotaExceededError extends Error {
  readonly kind: QuotaKind;
  readonly current: number;
  readonly next: number;
  readonly limit: number | null;
  readonly boardId?: string;

  constructor(kind: QuotaKind, current: number, next: number, limit: number | null, boardId?: string) {
    super(kind === 'advancedPlayback' ? 'Advanced playback settings require Stimmyz Pro.' : kind === 'padsPerBoard' ? `This board is full. Free boards support ${limit} pad placements each.` : `Free ${kind} limit is ${limit}.`);
    this.name = 'QuotaExceededError';
    this.kind = kind;
    this.current = current;
    this.next = next;
    this.limit = limit;
    if (boardId !== undefined) this.boardId = boardId;
  }
}

/** Enforce only net-new creation/placement. Existing or over-limit state can be edited and removed. */
export function assertNetNewCapacity(kind: QuotaKind, current: number, next: number, boardId?: string): void {
  if (!Number.isFinite(current) || !Number.isFinite(next) || current < 0 || next < 0) {
    throw new RangeError('Quota counts must be finite, non-negative numbers.');
  }
  if (isPro()) return;
  if (kind === 'advancedPlayback') {
    if (next > current) throw new QuotaExceededError(kind, current, next, null);
    return;
  }
  if (kind === 'padsPerBoard' && !boardId) throw new Error('A board ID is required to check pad capacity.');
  const limit = FREE_LIMITS[kind];
  if (next > current && next > limit) throw new QuotaExceededError(kind, current, next, limit, boardId);
}

/** Compare persisted placements by stable board ID and reject only net-new over-cap boards. */
export function assertBoardCapacity(currentBoards: readonly Board[], nextBoards: readonly Board[]): void {
  const previousById = new Map(currentBoards.map((board) => [board.id, board]));
  for (const board of nextBoards) {
    const previous = previousById.get(board.id);
    const current = previous?.pads.reduce((count, pad) => count + (pad.clipId === null ? 0 : 1), 0) ?? 0;
    const next = board.pads.reduce((count, pad) => count + (pad.clipId === null ? 0 : 1), 0);
    assertNetNewCapacity('padsPerBoard', current, next, board.id);
  }
}

export interface PlaybackPreference { gain: number; repeat: 'once' | 'loop' | 'three' }
const FREE_PLAYBACK: Readonly<PlaybackPreference> = Object.freeze({ gain: 1, repeat: 'once' });

/** Preserve stored Pro settings; apply ordinary playback whenever entitlement is not confirmed. */
export function getEffectivePlaybackPreference(stored: PlaybackPreference): PlaybackPreference {
  return isPro() ? { gain: stored.gain, repeat: stored.repeat } : { ...FREE_PLAYBACK };
}

