import test from 'node:test';
import assert from 'node:assert/strict';
import { appendTrailingFreePad, boardDistanceFromEnd, boardPageCount, boardPageCountWithTrailingPad, boardPageSlice, boardSoundsPerPage, nextBoardBatchCount, shouldAutoLoadBoardSounds, trailingPadVisible } from './boardNavigation.ts';

test('page capacity counts sounds only and Quick Add uses one grid cell', () => {
  assert.equal(boardSoundsPerPage(3), 11);
  assert.equal(boardSoundsPerPage(4), 15);
  assert.equal(boardPageCount(0, 3), 1);
  assert.equal(boardPageCount(11, 3), 1);
  assert.equal(boardPageCount(12, 3), 2);
  assert.equal(boardPageCount(15, 4), 1);
  assert.equal(boardPageCount(16, 4), 2);
});

test('page slices are bounded and scroll batches add full rows without skipping or overflow', () => {
  const sounds = Array.from({ length: 29 }, (_, index) => index);
  assert.deepEqual(boardPageSlice(sounds, 3, 0), sounds.slice(0, 11));
  assert.deepEqual(boardPageSlice(sounds, 3, 1), sounds.slice(11, 22));
  assert.deepEqual(boardPageSlice(sounds, 3, 2), sounds.slice(22, 29));
  assert.deepEqual(boardPageSlice(sounds, 4, -2), sounds.slice(0, 15));
  assert.equal(nextBoardBatchCount(15, 40, 3), 27);
  assert.equal(nextBoardBatchCount(15, 40, 4), 31);
  assert.equal(nextBoardBatchCount(31, 32, 4), 32);
});

test('Pages reserve a trailing free pad without shifting sound order or adding a page too early', () => {
  const sounds = (count) => Array.from({ length: count }, (_, index) => ({ id: `sound-${index + 1}`, clipId: `clip-${index + 1}` }));
  const virtual = { id: 'virtual', clipId: null };
  for (const [columns, capacity] of [[3, 11], [4, 15]]) {
    const fullPage = sounds(capacity);
    assert.equal(boardPageCountWithTrailingPad(capacity, columns), 2);
    const freePage = boardPageSlice(fullPage, columns, 1);
    assert.deepEqual(appendTrailingFreePad(freePage, [], capacity, virtual), [virtual]);
    assert.deepEqual(boardPageSlice(fullPage, columns, 0), fullPage, 'sound indices stay on their original page');
    const assignedIntoTrailing = [...fullPage, { id: `sound-${capacity + 1}`, clipId: `clip-${capacity + 1}` }];
    assert.equal(boardPageCountWithTrailingPad(assignedIntoTrailing.length, columns), 2, 'a fill immediately exposes its next free slot');
    assert.deepEqual(appendTrailingFreePad(boardPageSlice(assignedIntoTrailing, columns, 1), [], capacity, virtual).map((pad) => pad.id), [`sound-${capacity + 1}`, 'virtual']);
    assert.equal(boardPageCountWithTrailingPad(capacity * 2, columns), 3, 'the next page appears when the second page is full');
  }
  const twenty = sounds(20);
  assert.equal(boardPageCountWithTrailingPad(20, 3), 2);
  assert.equal(boardPageSlice(twenty, 3, 1).length, 9);
  assert.equal(appendTrailingFreePad(boardPageSlice(twenty, 3, 1), [], 2, virtual).at(-1).id, 'virtual');
});

test('real empty pads are reused, including holes, and Scroll reveals the trailing slot only after all sounds load', () => {
  const sounds = Array.from({ length: 11 }, (_, index) => ({ id: `sound-${index}`, clipId: `clip-${index}` }));
  const hole = { id: 'stored-empty-hole', clipId: null };
  const virtual = { id: 'virtual', clipId: null };
  assert.deepEqual(appendTrailingFreePad([], [hole], 11, virtual), [hole]);
  assert.equal(trailingPadVisible('scroll', 40, 15, false), false);
  assert.equal(trailingPadVisible('scroll', 40, 40, false), true);
  assert.equal(trailingPadVisible('scroll', 40, 40, true), false);
  assert.deepEqual(appendTrailingFreePad(sounds, [], 1, virtual).map((pad) => pad.id), [...sounds.map((pad) => pad.id), 'virtual']);
});

test('near-end auto loading ignores mount events and guards duplicate batch requests', () => {
  const request = { userScrolled: true, distanceFromEnd: 80, nearEndDistance: 240, loadedSoundCount: 15, totalSoundCount: 80, lastRequestedSoundCount: -1 };
  assert.equal(shouldAutoLoadBoardSounds({ ...request, userScrolled: false }), false);
  assert.equal(shouldAutoLoadBoardSounds({ ...request, distanceFromEnd: 400 }), false);
  assert.equal(shouldAutoLoadBoardSounds(request), true);
  assert.equal(shouldAutoLoadBoardSounds({ ...request, lastRequestedSoundCount: 15 }), false);
  assert.equal(shouldAutoLoadBoardSounds({ ...request, loadedSoundCount: 31, lastRequestedSoundCount: 15 }), true);
  assert.equal(shouldAutoLoadBoardSounds({ ...request, loadedSoundCount: 80 }), false);
});

test('end distance uses the real viewport position so a prior scroll does not load from the top', () => {
  const request = { userScrolled: true, nearEndDistance: 240, loadedSoundCount: 47, totalSoundCount: 500, lastRequestedSoundCount: -1 };
  const distanceAtTop = boardDistanceFromEnd(2400, 600, 0);
  const distanceNearEnd = boardDistanceFromEnd(2400, 600, 1560);
  assert.equal(distanceAtTop, 1800);
  assert.equal(shouldAutoLoadBoardSounds({ ...request, distanceFromEnd: distanceAtTop }), false);
  assert.equal(shouldAutoLoadBoardSounds({ ...request, distanceFromEnd: distanceNearEnd }), true);
});
