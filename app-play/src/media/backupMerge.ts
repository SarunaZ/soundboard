import { generatedClipId, parseClipCatalog, type SavedClip } from '../data/catalog.ts';
import { parseBoardCollection, type Board, type BoardCollection, type BoardPad } from '../data/boardModel.ts';
import type { ClipPlaybackPreferences } from '../data/clipPlayback.ts';
import type { ClipPresentation } from '../data/presentation.ts';
import type { PlayPreferences } from '../data/preferences.ts';

export interface BackupMergeInput {
  clips: SavedClip[];
  boards: BoardCollection;
  presentations: Record<string, ClipPresentation>;
  playback: ClipPlaybackPreferences;
  preferences: PlayPreferences;
}
export interface BackupMergeResult extends BackupMergeInput { importedClipIds: string[] }

const DEFAULT_BOARD_ID = '00000000-0000-4000-8000-000000000001';

function isMain(board: Board): boolean {
  // Board names are user-editable labels. Only the stable seeded ID identifies
  // the shared default board; legacy/custom boards named Main remain distinct.
  return board.id === DEFAULT_BOARD_ID;
}

function assignmentKey(pad: BoardPad): string {
  return JSON.stringify([pad.clipId, pad.label ?? null, pad.color ?? null]);
}

function assignedPads(board: Board): BoardPad[] { return board.pads.filter((pad) => pad.clipId !== null); }

function mergeMainPads(canonical: Board, sources: Board[]): BoardPad[] {
  const pads = canonical.pads.map((pad) => ({ ...pad }));
  const padIds = new Set(pads.map(({ id }) => id));
  const counts = new Map<string, number>();
  for (const pad of pads) if (pad.clipId !== null) counts.set(assignmentKey(pad), (counts.get(assignmentKey(pad)) ?? 0) + 1);

  const missing: BoardPad[] = [];
  for (const source of sources) {
    const incomingCounts = new Map<string, number>();
    for (const pad of assignedPads(source)) {
      const key = assignmentKey(pad);
      const occurrence = (incomingCounts.get(key) ?? 0) + 1;
      incomingCounts.set(key, occurrence);
      if (occurrence > (counts.get(key) ?? 0)) {
        missing.push(pad);
        counts.set(key, occurrence);
      }
    }
  }

  let emptyCursor = 0;
  for (const incoming of missing) {
    while (emptyCursor < pads.length && pads[emptyCursor]!.clipId !== null) emptyCursor += 1;
    if (emptyCursor < pads.length) {
      const destination = pads[emptyCursor]!;
      pads[emptyCursor] = { ...incoming, id: destination.id };
      emptyCursor += 1;
      continue;
    }
    let id = incoming.id;
    while (padIds.has(id)) id = generatedClipId();
    padIds.add(id);
    pads.push({ ...incoming, id });
  }
  return pads;
}

function mergeBoards(existing: BoardCollection, backup: BoardCollection): BoardCollection {
  const existingMainIndices = existing.boards.flatMap((board, index) => isMain(board) ? [index] : []);
  const importedMain = backup.boards.filter(isMain);
  const canonicalExistingIndex = existingMainIndices[0];
  const hasExistingMain = canonicalExistingIndex !== undefined;

  let canonical: Board | undefined = hasExistingMain
    ? existing.boards[canonicalExistingIndex]!
    : importedMain[0];

  const existingMainBoards = existingMainIndices.map((index) => existing.boards[index]!);
  const isExistingMainPopulated = existingMainBoards.some((board) => assignedPads(board).length > 0);
  const incomingMainSources = hasExistingMain ? importedMain : importedMain.slice(1);
  let mergedCanonical: Board | undefined;
  let canonicalId = canonical?.id;

  if (canonical) {
    const nonMainExisting = existing.boards.filter((board) => !isMain(board));
    const nonMainIds = new Set(nonMainExisting.map(({ id }) => id));
    if (!hasExistingMain && canonicalId && nonMainIds.has(canonicalId)) {
      do { canonicalId = generatedClipId(); } while (nonMainIds.has(canonicalId));
    }
    const allExistingMain = hasExistingMain ? existingMainBoards : [];
    const sources = [...allExistingMain.slice(1), ...incomingMainSources];
    const pads = mergeMainPads(canonical, sources);
    const layoutSource = !isExistingMainPopulated ? importedMain[0] : undefined;
    mergedCanonical = {
      ...canonical,
      id: canonicalId!,
      pads,
      ...(layoutSource ? {
        pageIndex: layoutSource.pageIndex,
        grid: layoutSource.grid,
        navigation: layoutSource.navigation,
        scrollbarSide: layoutSource.scrollbarSide,
        allowOverlap: layoutSource.allowOverlap,
      } : {}),
    };
  }

  const boards: Board[] = [];
  for (let index = 0; index < existing.boards.length; index += 1) {
    const board = existing.boards[index]!;
    if (isMain(board)) {
      if (index === canonicalExistingIndex && mergedCanonical) {
        boards.push(mergedCanonical);
      }
      continue;
    }
    boards.push(board);
  }

  const boardIds = new Set(boards.map(({ id }) => id));
  const fingerprint = (board: Board) => JSON.stringify({ ...board, id: undefined });
  const existingNonMain = existing.boards.filter((board) => !isMain(board));
  const existingFingerprintById = new Map<string, string>();
  const existingFingerprintCounts = new Map<string, number>();
  for (const board of existingNonMain) {
    const key = fingerprint(board);
    existingFingerprintById.set(board.id, key);
    existingFingerprintCounts.set(key, (existingFingerprintCounts.get(key) ?? 0) + 1);
  }

  const importedNonMain = backup.boards.filter((board) => !isMain(board));
  const importedFingerprints = new Map(importedNonMain.map((board) => [board, fingerprint(board)]));
  const matchedIncoming = new Set<Board>();

  // First reserve every exact ID-and-content match, regardless of backup order.
  // Otherwise an earlier content-only match could consume the identical peer
  // and force a later exact-ID board to be remapped unnecessarily.
  for (const board of importedNonMain) {
    const key = importedFingerprints.get(board)!;
    if (existingFingerprintById.get(board.id) === key) {
      matchedIncoming.add(board);
      existingFingerprintCounts.set(key, existingFingerprintCounts.get(key)! - 1);
    }
  }

  for (const board of backup.boards) {
    if (isMain(board)) {
      if (!hasExistingMain && board === importedMain[0] && mergedCanonical) {
        if (!boards.some((candidate) => candidate.id === mergedCanonical!.id)) boards.push(mergedCanonical);
        boardIds.add(mergedCanonical.id);
      }
      continue;
    }
    if (matchedIncoming.has(board)) continue;
    const key = importedFingerprints.get(board)!;
    const remaining = existingFingerprintCounts.get(key) ?? 0;
    if (remaining > 0) {
      existingFingerprintCounts.set(key, remaining - 1);
      continue;
    }
    if (!boardIds.has(board.id)) {
      boardIds.add(board.id);
      boards.push(board);
    } else {
      let id: string;
      do { id = generatedClipId(); } while (boardIds.has(id));
      boardIds.add(id);
      boards.push({ ...board, id });
    }
  }


  const collapsedMainIds = new Set(existingMainBoards.map(({ id }) => id));
  const activeBoardId = hasExistingMain && collapsedMainIds.has(existing.activeBoardId)
    ? mergedCanonical!.id
    : existing.activeBoardId;
  return parseBoardCollection({ version: 1, activeBoardId, boards });
}

/** Merge clips and boards by stable IDs, while folding restored Main assignments into one canonical board. */
export function mergePlayBackup(existing: BackupMergeInput, backup: BackupMergeInput): BackupMergeResult {
  const validExistingBoards = parseBoardCollection(existing.boards);
  const validBackupBoards = parseBoardCollection(backup.boards);
  const currentIds = new Set(existing.clips.map(({ id }) => id));
  const imported = backup.clips.filter(({ id }) => !currentIds.has(id));
  const clips = parseClipCatalog({ version: 1, clips: [...existing.clips, ...imported] }).clips;
  const boards = mergeBoards(validExistingBoards, validBackupBoards);
  const presentations = { ...backup.presentations, ...existing.presentations };
  const playback = { ...backup.playback, ...existing.playback };
  return { clips, boards, presentations, playback, preferences: {
    ...backup.preferences,
    nextPadColorIndex: Math.max(existing.preferences.nextPadColorIndex, backup.preferences.nextPadColorIndex),
  }, importedClipIds: imported.map(({ id }) => id) };
}
