import type { Usage } from '../monetization/limits.ts';
import { loadBoards } from './boards.ts';
import { loadLocalClips } from './library.ts';

/** Read current persisted usage. Every occupied board slot counts, including repeated clip references. */
export function getUsage(): Usage {
  const boards = loadBoards();
  const clips = loadLocalClips();
  return {
    padPlacements: boards.boards.reduce((total, board) => total + board.pads.filter((pad) => pad.clipId !== null).length, 0),
    boards: boards.boards.length,
    librarySounds: new Set(clips.map(({ id }) => id)).size,
  };
}
