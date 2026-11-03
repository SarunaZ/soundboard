import { generatedClipId } from '../data/catalog.ts';
import { parseBoardCollection, type BoardCollection } from '../data/boardModel.ts';
import { assertNetNewCapacity } from '../monetization/limits.ts';

export interface MergedTransferBoards {
  boards: BoardCollection;
  boardsAdded: number;
}

/** Merge imported boards by full content, ignoring only their board IDs. */
export function mergeTransferBoards(existingValue: BoardCollection, importedValue: BoardCollection): MergedTransferBoards {
  const existing = parseBoardCollection(existingValue);
  const imported = parseBoardCollection(importedValue);
  const boards = [...existing.boards];
  const ids = new Set(boards.map(({ id }) => id));
  const fingerprint = (board: BoardCollection['boards'][number]) => {
    const { id: _id, ...content } = board;
    return JSON.stringify(content);
  };
  const fingerprintIds = new Map<string, string[]>();
  for (const board of boards) {
    const content = fingerprint(board);
    fingerprintIds.set(content, [...(fingerprintIds.get(content) ?? []), board.id]);
  }
  const importedIds = new Map<string, string>();
  let boardsAdded = 0;

  for (const board of imported.boards) {
    const content = fingerprint(board);
    const matchingIds = fingerprintIds.get(content);
    const matchingId = matchingIds?.shift();
    if (matchingId) {
      importedIds.set(board.id, matchingId);
      continue;
    }
    let id = board.id;
    if (ids.has(id)) {
      do { id = generatedClipId(); } while (ids.has(id));
    }
    const restored = id === board.id ? board : { ...board, id };
    boards.push(restored);
    ids.add(id);
    importedIds.set(board.id, id);
    boardsAdded += 1;
  }

  assertNetNewCapacity('boards', existing.boards.length, boards.length);
  const placements = (collection: BoardCollection) => collection.boards.reduce((total, board) => total + board.pads.filter((pad) => pad.clipId !== null).length, 0);
  assertNetNewCapacity('padPlacements', placements(existing), placements({ ...existing, boards }));
  const activeBoardId = importedIds.get(imported.activeBoardId);
  if (!activeBoardId) throw new Error('The transfer does not contain its selected board.');
  return {
    boards: parseBoardCollection({ ...existing, boards, activeBoardId }),
    boardsAdded,
  };
}
