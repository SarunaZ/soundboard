import type { Usage } from '../monetization/limits.ts';
import { loadBoards } from './boards.ts';
import { countOccupiedPads } from './boardModel.ts';
import { loadLocalClips } from './library.ts';

/** Read current persisted usage. Every occupied board slot counts, including repeated clip references. */
export function getUsage(): Usage {
  const boards = loadBoards();
  const clips = loadLocalClips();
  const placementsByBoard: Record<string, number> = {};
  for (const board of boards.boards) placementsByBoard[board.id] = countOccupiedPads(board);
  return {
    boards: boards.boards.length,
    librarySounds: new Set(clips.map(({ id }) => id)).size,
    placementsByBoard,
  };
}
