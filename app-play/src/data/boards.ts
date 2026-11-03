import { File } from 'expo-file-system';
import { assertNetNewCapacity } from '../monetization/limits.ts';

import { PLAY_LIBRARY_DIRECTORY, emptyOrRecoveredSnapshot, registerSnapshotParser, writeSnapshot } from './snapshot.ts';
import {
  addClipToBoardModel,
  clearPadModel,
  createBoardModel,
  deleteBoardModel,
  emptyBoardCollection,
  movePadModel,
  parseBoardCollection,
  removeClipAssignmentsModel,
  reorderPadModel,
  reorderBoardModel,
  renameBoardModel,
  renamePadModel,
  selectBoardModel,
  setBoardPreferencesModel,
  type Board,
  type BoardCollection,
  type BoardPreferencePatch,
} from './boardModel.ts';

export type { Board, BoardCollection, BoardPad, BoardPreferencePatch } from './boardModel';

const COLLECTION_FILE = new File(PLAY_LIBRARY_DIRECTORY, 'boards.json');
const BACKUP_FILE = new File(PLAY_LIBRARY_DIRECTORY, 'boards.backup.json');
registerSnapshotParser('boards.json', parseBoardCollection);
function nextBoardsFile(): File {
  return new File(PLAY_LIBRARY_DIRECTORY, 'boards.next.json');
}

function readBoards(): BoardCollection {
  const collection = emptyOrRecoveredSnapshot(COLLECTION_FILE, BACKUP_FILE, emptyBoardCollection, parseBoardCollection, nextBoardsFile());
  // Migrate only an exact seed-shaped first-run board. Preserve names on any
  // board that shows other edits; reruns are idempotent after this write.
  const seed = collection.boards.find(({ id }) => id === '00000000-0000-4000-8000-000000000001');
  const untouchedDefault = { ...emptyBoardCollection().boards[0]!, name: 'Main' };
  if (seed?.name === 'Main' && JSON.stringify(seed) === JSON.stringify(untouchedDefault)) {
    const migrated = { ...collection, boards: collection.boards.map((board) => board === seed ? { ...board, name: 'Main Stage' } : board) };
    return writeSnapshot(migrated, parseBoardCollection, COLLECTION_FILE, BACKUP_FILE, nextBoardsFile());
  }
  return collection;
}

export function loadBoards(): BoardCollection {
  return readBoards();
}

export function saveBoards(collection: BoardCollection): BoardCollection {
  const current = readBoards();
  const next = parseBoardCollection(collection);
  assertNetNewCapacity('boards', current.boards.length, next.boards.length);
  assertNetNewCapacity('padPlacements', occupiedPlacements(current), occupiedPlacements(next));
  return writeSnapshot(next, parseBoardCollection, COLLECTION_FILE, BACKUP_FILE, nextBoardsFile());
}

function occupiedPlacements(collection: BoardCollection): number {
  return collection.boards.reduce((total, board) => total + board.pads.filter((pad) => pad.clipId !== null).length, 0);
}

export function createBoard(name: string): Board {
  const next = createBoardModel(readBoards(), name);
  saveBoards(next);
  return next.boards.find(({ id }) => id === next.activeBoardId)!;
}

export function selectBoard(boardId: string): BoardCollection {
  return saveBoards(selectBoardModel(readBoards(), boardId));
}

export function renameBoard(boardId: string, name: string): BoardCollection {
  return saveBoards(renameBoardModel(readBoards(), boardId, name));
}

export function deleteBoard(boardId: string): BoardCollection {
  return saveBoards(deleteBoardModel(readBoards(), boardId));
}

export function reorderBoard(boardId: string, targetBoardId: string): BoardCollection {
  return saveBoards(reorderBoardModel(readBoards(), boardId, targetBoardId));
}

export function addClipToBoard(clipId: string, boardId?: string, padId?: string): BoardCollection {
  const current = readBoards();
  return saveBoards(addClipToBoardModel(current, clipId, boardId ?? current.activeBoardId, padId));
}

export function clearPad(boardId: string, padId: string): BoardCollection {
  return saveBoards(clearPadModel(readBoards(), boardId, padId));
}

export function renamePad(boardId: string, padId: string, label?: string): BoardCollection {
  return saveBoards(renamePadModel(readBoards(), boardId, padId, label));
}

export function reorderPad(boardId: string, padId: string, targetPadId: string): BoardCollection {
  return saveBoards(reorderPadModel(readBoards(), boardId, padId, targetPadId));
}

export function movePad(fromBoardId: string, fromPadId: string, toBoardId: string, toPadId?: string): BoardCollection {
  return saveBoards(movePadModel(readBoards(), fromBoardId, fromPadId, toBoardId, toPadId));
}

export function removeClipAssignments(clipId: string, collection = readBoards()): BoardCollection {
  return removeClipAssignmentsModel(collection, clipId);
}

export function setBoardPreferences(boardId: string, patch: BoardPreferencePatch): BoardCollection {
  return saveBoards(setBoardPreferencesModel(readBoards(), boardId, patch));
}
