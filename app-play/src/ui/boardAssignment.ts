import type { BoardCollection } from '../data/boardModel';

export type AssignmentRequest = { boardId: string; padId?: string; expectedClipId?: string | null } | null;
export type AssignmentDestination = { boardId: string; padId?: string };

/** Resolve the pad that actually contains a clip after an assignment attempt. */
export function resolveAssignedPad(collection: BoardCollection, boardId: string, clipId: string, explicitPadId?: string): string {
  const board = collection.boards.find((candidate) => candidate.id === boardId);
  if (!board) throw new Error('The selected board no longer exists.');
  if (explicitPadId !== undefined) {
    const pad = board.pads.find((candidate) => candidate.id === explicitPadId);
    if (!pad) throw new Error('The selected pad no longer exists.');
    if (pad.clipId !== clipId) throw new Error('The selected pad does not contain this sound.');
    return pad.id;
  }
  const pad = board.pads.find((candidate) => candidate.clipId === clipId);
  if (!pad) throw new Error('The sound is not assigned to the selected board.');
  return pad.id;
}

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
