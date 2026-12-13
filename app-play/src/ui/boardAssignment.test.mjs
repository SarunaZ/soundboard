import assert from 'node:assert/strict';
import test from 'node:test';
import { addClipToBoardModel, emptyBoardCollection } from '../data/boardModel.ts';
import { planNewClipAssignment, resolveAssignedPad } from './boardAssignment.ts';

const clipA = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const clipB = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

test('a null creation target assigns to the active board next empty pad and appends only when full', () => {
  const initial = emptyBoardCollection();
  const destination = planNewClipAssignment(initial, null);
  assert.equal(destination.boardId, initial.activeBoardId);
  assert.equal(destination.padId, initial.boards[0].pads[0].id);
  const assigned = addClipToBoardModel(initial, clipA, destination.boardId, destination.padId);
  assert.equal(assigned.boards[0].pads[0].clipId, clipA);
  assert.equal(assigned.boards[0].pads[1].clipId, null);

  const full = { ...initial, boards: [{ ...initial.boards[0], pads: initial.boards[0].pads.map((pad) => ({ ...pad, clipId: clipB })) }] };
  const append = planNewClipAssignment(full, null);
  assert.equal(append.padId, undefined);
  const appended = addClipToBoardModel(full, clipA, append.boardId, append.padId);
  assert.equal(appended.boards[0].pads.length, full.boards[0].pads.length + 1);
  assert.equal(appended.boards[0].pads.at(-1).clipId, clipA);
});

test('explicit captured pad remains the destination and a stale expected clip blocks replacement', () => {
  const initial = emptyBoardCollection();
  const padId = initial.boards[0].pads[0].id;
  const request = { boardId: initial.activeBoardId, padId, expectedClipId: null };
  assert.deepEqual(planNewClipAssignment(initial, request), { boardId: request.boardId, padId });
  assert.throws(() => planNewClipAssignment({ ...initial, boards: [{ ...initial.boards[0], pads: [{ ...initial.boards[0].pads[0], clipId: clipB }, ...initial.boards[0].pads.slice(1)] }] }, request), /changed while you were editing/);
});

test('assignment reveal resolves existing pads after sparse/full append retries and honors duplicate placements', () => {
  const initial = emptyBoardCollection();
  const sparsePads = initial.boards[0].pads.map((pad, index) => ({ ...pad, clipId: index === 4 ? clipA : null }));
  const sparse = { ...initial, boards: [{ ...initial.boards[0], pads: sparsePads }] };
  assert.deepEqual(addClipToBoardModel(sparse, clipA, initial.activeBoardId), sparse);
  assert.equal(resolveAssignedPad(sparse, initial.activeBoardId, clipA), sparsePads[4].id);

  const fullPads = initial.boards[0].pads.map((pad, index) => ({ ...pad, clipId: index === 4 || index === 8 ? clipA : clipB }));
  const full = { ...initial, boards: [{ ...initial.boards[0], pads: fullPads }] };
  assert.deepEqual(addClipToBoardModel(full, clipA, initial.activeBoardId), full);
  assert.equal(resolveAssignedPad(full, initial.activeBoardId, clipA), fullPads[4].id);
  assert.equal(resolveAssignedPad(full, initial.activeBoardId, clipA, fullPads[8].id), fullPads[8].id);
});

test('assignment reveal resolves the actual fresh explicit destination', () => {
  const initial = emptyBoardCollection();
  const explicitPadId = initial.boards[0].pads[7].id;
  const assigned = addClipToBoardModel(initial, clipA, initial.activeBoardId, explicitPadId);
  assert.equal(resolveAssignedPad(assigned, initial.activeBoardId, clipA, explicitPadId), explicitPadId);
});

test('assignment reveal rejects missing boards, missing pads, mismatched pads, and absent clips', () => {
  const initial = emptyBoardCollection();
  const padId = initial.boards[0].pads[0].id;
  assert.throws(() => resolveAssignedPad(initial, clipB, clipA), /board no longer exists/);
  assert.throws(() => resolveAssignedPad(initial, initial.activeBoardId, clipA, clipB), /pad no longer exists/);
  assert.throws(() => resolveAssignedPad(initial, initial.activeBoardId, clipA, padId), /does not contain this sound/);
  assert.throws(() => resolveAssignedPad(initial, initial.activeBoardId, clipA), /not assigned/);
});

test('Pro board assignment has no inherited Dev ceiling and preserves existing pads', () => {
  const initial = emptyBoardCollection();
  const pads = Array.from({ length: 1_037 }, (_unused, index) => ({
    id: `00000000-0000-4000-8000-${index.toString(16).padStart(12, '0')}`,
    clipId: clipB,
  }));
  const full = { ...initial, boards: [{ ...initial.boards[0], pads }] };
  const destination = planNewClipAssignment(full, null);
  assert.equal(destination.padId, undefined);
  const next = addClipToBoardModel(full, clipA, destination.boardId, destination.padId);
  assert.equal(next.boards[0].pads.length, pads.length + 1);
  assert.ok(next.boards[0].pads.slice(0, pads.length).every((pad) => pad.clipId === clipB));
  assert.equal(next.boards[0].pads.at(-1).clipId, clipA);
});
