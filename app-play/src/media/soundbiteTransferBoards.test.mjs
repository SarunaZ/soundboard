import assert from 'node:assert/strict';
import test from 'node:test';

import { emptyBoardCollection, parseBoardCollection } from '../data/boardModel.ts';
import { publishEntitlement } from '../monetization/entitlements.ts';
import { mergeTransferBoards } from './soundbiteTransferBoards.ts';

const uid = (tail) => `00000000-0000-4000-8000-${String(tail).padStart(12, '0')}`;

function board(id, name, overrides = {}) {
  return {
    id, name, pads: [
      { id: uid(101), clipId: null, label: 'Open', color: '#aabbcc' },
      { id: uid(102), clipId: uid(201), label: 'Clip label', color: '#112233' },
    ], pageIndex: 2, grid: '3x4', navigation: 'scroll', scrollbarSide: 'left', allowOverlap: true,
    ...overrides,
  };
}

test('merge keeps current boards, restores ordered board content, and selects imported active board', () => {
  publishEntitlement({ tier: 'pro', status: 'verified', verifiedAt: Date.now() });
  const current = emptyBoardCollection();
  const currentBoard = { ...current.boards[0], name: 'Keep me', pads: current.boards[0].pads.map((pad) => ({ ...pad })) };
  current.boards = [currentBoard];
  const imported = parseBoardCollection({
    version: 1, activeBoardId: uid(3), boards: [
      board(uid(1), 'First'),
      board(uid(2), 'Second', { pageIndex: 0, grid: '4x4', navigation: 'pages', scrollbarSide: 'right', allowOverlap: false }),
      board(uid(3), 'Active'),
    ],
  });

  const result = mergeTransferBoards(current, imported);
  assert.equal(result.boardsAdded, 3);
  assert.deepEqual(result.boards.boards.map(({ name }) => name), ['Keep me', 'First', 'Second', 'Active']);
  assert.equal(result.boards.activeBoardId, uid(3));
  assert.deepEqual({ ...result.boards.boards[1], id: imported.boards[0].id }, imported.boards[0]);
  assert.deepEqual(result.boards.boards[2], imported.boards[1]);
  publishEntitlement({ tier: 'free', status: 'unverified', verifiedAt: null });
});

test('merge remaps conflicting IDs and repeated transfer deduplicates by content', () => {
  const current = emptyBoardCollection();
  const conflict = board(current.boards[0].id, 'Imported conflict');
  const imported = parseBoardCollection({ version: 1, activeBoardId: conflict.id, boards: [conflict] });
  const first = mergeTransferBoards(current, imported);
  assert.equal(first.boardsAdded, 1);
  assert.notEqual(first.boards.activeBoardId, conflict.id);
  assert.deepEqual(first.boards.boards[1], { ...conflict, id: first.boards.activeBoardId });

  const second = mergeTransferBoards(first.boards, imported);
  assert.equal(second.boardsAdded, 0);
  assert.equal(second.boards.boards.length, first.boards.boards.length);
  assert.equal(second.boards.activeBoardId, first.boards.activeBoardId);
});

test('merge preserves distinct identical boards from one transfer and deduplicates each on repeat', () => {
  const current = emptyBoardCollection();
  const one = board(uid(20), 'Same layout');
  const two = { ...one, id: uid(21) };
  const imported = parseBoardCollection({ version: 1, activeBoardId: two.id, boards: [one, two] });
  const first = mergeTransferBoards(current, imported);
  assert.equal(first.boardsAdded, 2);
  assert.deepEqual(first.boards.boards.slice(1).map(({ name }) => name), ['Same layout', 'Same layout']);
  const second = mergeTransferBoards(first.boards, imported);
  assert.equal(second.boardsAdded, 0);
  assert.equal(second.boards.boards.length, first.boards.boards.length);
  assert.equal(second.boards.activeBoardId, two.id);
});

test('merge deduplicates equal content and accepts more than 100 boards for Pro', () => {
  const current = emptyBoardCollection();
  const same = { ...current.boards[0], id: uid(4) };
  const duplicateCollection = parseBoardCollection({ version: 1, activeBoardId: same.id, boards: [same] });
  const duplicate = mergeTransferBoards(current, duplicateCollection);
  assert.equal(duplicate.boardsAdded, 0);
  assert.equal(duplicate.boards.activeBoardId, current.activeBoardId);

  const many = Array.from({ length: 100 }, (_, index) => board(uid(index + 1000), `Board ${index}`));
  const tooMany = parseBoardCollection({ version: 1, activeBoardId: many[0].id, boards: many });
  publishEntitlement({ tier: 'pro', status: 'verified', verifiedAt: Date.now() });
  const expanded = mergeTransferBoards(current, tooMany);
  assert.equal(expanded.boards.boards.length, 101);
  publishEntitlement({ tier: 'free', status: 'unverified', verifiedAt: null });
});

test('folder transfer rejects a new over-cap board with its stable destination ID', () => {
  publishEntitlement({ tier: 'free', status: 'verified', verifiedAt: Date.now() });
  const current = emptyBoardCollection();
  const importedBoardId = uid(40);
  const pads = Array.from({ length: 25 }, (_, index) => ({ id: uid(100 + index), clipId: uid(300 + index) }));
  const imported = parseBoardCollection({ version: 1, activeBoardId: importedBoardId, boards: [board(importedBoardId, 'Too full', { pads })] });
  assert.throws(() => mergeTransferBoards(current, imported), (error) => error.name === 'QuotaExceededError' && error.kind === 'padsPerBoard' && error.boardId === importedBoardId && error.current === 0 && error.next === 25 && error.limit === 24);
});
