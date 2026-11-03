import type { BoardCollection } from '../data/boardModel';

export type AssignmentRequest = { boardId: string; padId?: string; expectedClipId?: string | null } | null;
export type AssignmentDestination = { boardId: string; padId?: string };

export function planNewClipAssignment(collection: BoardCollection, target: AssignmentRequest): AssignmentDestination {
  const boardId = target?.boardId ?? collection.activeBoardId;
  const board = collection.boards.find((candidate) => candidate.id === boardId);
  if (!board) throw new Error('The selected board no longer exists.');
  if (target?.padId !== undefined) {
    const pad = board.pads.find((candidate) => candidate.id === target.padId);
    if (!pad) throw new Error('The selected pad no longer exists.');
    if (target.expectedClipId !== undefined && pad.clipId !== target.expectedClipId) {
      throw new Error('The selected pad changed while you were editing. The sound is saved in Library; review the pad before retrying.');
    }
    return { boardId, padId: target.padId };
  }
  return { boardId, padId: board.pads.find((pad) => pad.clipId === null)?.id };
}
