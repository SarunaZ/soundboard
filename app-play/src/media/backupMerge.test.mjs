import assert from 'node:assert/strict';
import test from 'node:test';

import { emptyBoardCollection } from '../data/boardModel.ts';
import { mergePlayBackup } from './backupMerge.ts';

const firstId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const secondId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const thirdId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const fourthId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const mainBoardId = '00000000-0000-4000-8000-000000000001';
const clip = (id, title) => ({ id, title, durationMs: 1200, createdAt: '2026-10-17T00:00:00.000Z', extension: 'wav' });
const prefs = (appearance, nextPadColorIndex = 15) => ({ version: 5, appearance: appearance === 'Coffee' ? 'Chocolate' : appearance, quickAction: 'file', masterVolume: 1, nextPadColorIndex });
const padId = (number) => `${String(number).padStart(8, '0')}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`;
const assigned = (number, clipId, label, color) => ({ id: padId(number), clipId, ...(label ? { label } : {}), ...(color ? { color } : {}) });
const board = (id, name, pads = [], overrides = {}) => ({
  id, name, pads, pageIndex: 0, grid: '4x4', navigation: 'pages', scrollbarSide: 'right', allowOverlap: false, ...overrides,
});
const collection = (boards, activeBoardId = boards[0].id) => ({ version: 1, activeBoardId, boards });
const state = (boards, overrides = {}) => ({ clips: [], boards, presentations: {}, playback: {}, preferences: prefs('Mint'), ...overrides });

test('fresh default Main adopts imported layout and assignments without creating another Main', () => {
  const currentBoards = emptyBoardCollection();
  const backupBoards = collection([board(mainBoardId, ' main ', [assigned(1, firstId, 'Welcome', '#112233')], { grid: '3x4', navigation: 'scroll', scrollbarSide: 'left', allowOverlap: true, pageIndex: 3 })]);
  const merged = mergePlayBackup(state(currentBoards), state(backupBoards));
  assert.equal(merged.boards.boards.filter(({ name }) => ['main', 'main stage'].includes(name.trim().toLowerCase())).length, 1);
  assert.equal(merged.boards.boards[0].id, currentBoards.boards[0].id);
  assert.deepEqual(merged.boards.boards[0].pads[0], { ...assigned(1, firstId, 'Welcome', '#112233'), id: currentBoards.boards[0].pads[0].id });
  assert.deepEqual({ grid: merged.boards.boards[0].grid, navigation: merged.boards.boards[0].navigation, scrollbarSide: merged.boards.boards[0].scrollbarSide, allowOverlap: merged.boards.boards[0].allowOverlap, pageIndex: merged.boards.boards[0].pageIndex }, { grid: '3x4', navigation: 'scroll', scrollbarSide: 'left', allowOverlap: true, pageIndex: 3 });
});

test('repeated restore is idempotent and a changed backup appends only new assignments', () => {
  const current = state(emptyBoardCollection());
  const backup = state(collection([board(mainBoardId, 'Main', [assigned(1, firstId, 'First')], { navigation: 'scroll' })]));
  const first = mergePlayBackup(current, backup);
  const again = mergePlayBackup(first, backup);
  assert.deepEqual(again.boards, first.boards);
  const changed = state(collection([board(mainBoardId, 'Main', [assigned(1, firstId, 'First'), assigned(2, secondId, 'Second')], { navigation: 'pages' })]));
  const updated = mergePlayBackup(again, changed);
  assert.equal(updated.boards.boards.filter(({ name }) => ['main', 'main stage'].includes(name.trim().toLowerCase())).length, 1);
  assert.deepEqual(updated.boards.boards[0].pads.filter(({ clipId }) => clipId).map(({ clipId, label }) => [clipId, label]), [[firstId, 'First'], [secondId, 'Second']]);
  assert.equal(updated.boards.boards[0].navigation, 'scroll', 'a populated current Main keeps its layout');
});

test('occupied pad ID collision keeps both assignments and preserves current label and color', () => {
  const currentBoard = board(mainBoardId, 'Main', [assigned(1, firstId, 'Current label', '#123456')]);
  const incomingBoard = board(mainBoardId, 'Main', [assigned(1, secondId, 'Imported label', '#abcdef')]);
  const merged = mergePlayBackup(state(collection([currentBoard])), state(collection([incomingBoard])));
  const pads = merged.boards.boards[0].pads.filter(({ clipId }) => clipId);
  assert.deepEqual(pads.map(({ clipId, label, color }) => [clipId, label, color]), [[firstId, 'Current label', '#123456'], [secondId, 'Imported label', '#abcdef']]);
  assert.notEqual(pads[0].id, pads[1].id);
});

test('same clip keeps distinct label/color assignments and repeated identical occurrences by multiplicity', () => {
  const original = board(mainBoardId, 'Main', [assigned(1, firstId, 'Laugh', '#111111')]);
  const incoming = board(mainBoardId, 'Main', [
    assigned(2, firstId, 'Laugh', '#111111'),
    assigned(3, firstId, 'Cheer', '#222222'),
    assigned(4, firstId, 'Laugh', '#111111'),
  ]);
  const merged = mergePlayBackup(state(collection([original])), state(collection([incoming])));
  const selected = merged.boards.boards[0].pads.filter(({ clipId }) => clipId);
  assert.deepEqual(selected.map(({ label, color }) => [label, color]), [['Laugh', '#111111'], ['Cheer', '#222222'], ['Laugh', '#111111']]);
  assert.equal(mergePlayBackup(merged, state(collection([incoming]))).boards.boards[0].pads.filter(({ clipId }) => clipId).length, 3);
});

test('boards sharing Main labels retain separate identities and assignments during restore', () => {
  const canonical = board(mainBoardId, 'Main', [assigned(1, firstId, 'Same')]);
  const duplicate = board(secondId, ' main ', [assigned(2, firstId, 'Same'), assigned(3, secondId, 'New')], { navigation: 'scroll' });
  const currentBoards = collection([canonical, duplicate], secondId);
  const backupBoards = collection([board(thirdId, 'MAIN', [assigned(4, firstId, 'Same'), assigned(5, thirdId, 'Backup')])]);
  const merged = mergePlayBackup(state(currentBoards), state(backupBoards));
  assert.equal(merged.boards.boards.filter(({ name }) => name.trim().toLowerCase() === 'main').length, 3);
  assert.equal(merged.boards.activeBoardId, secondId);
  assert.deepEqual(merged.boards.boards.map(({ id }) => id), [mainBoardId, secondId, thirdId]);
  assert.deepEqual(merged.boards.boards.map(({ pads }) => pads.filter(({ clipId }) => clipId).map(({ clipId }) => clipId)), [[firstId], [firstId, secondId], [firstId, thirdId]]);
});

test('uses first imported Main when no current Main exists and keeps current active non-Main', () => {
  const currentBoards = collection([board(firstId, 'Travel')]);
  const backupBoards = collection([board(mainBoardId, 'Main', [assigned(1, secondId, 'Main sound')]), board(thirdId, 'main', [assigned(2, thirdId, 'Other sound')])], thirdId);
  const merged = mergePlayBackup(state(currentBoards), state(backupBoards));
  assert.equal(merged.boards.activeBoardId, firstId);
  assert.equal(merged.boards.boards.filter(({ name }) => name.trim().toLowerCase() === 'main').length, 2);
  assert.deepEqual(merged.boards.boards.map(({ name }) => name), ['Travel', 'Main', 'main']);
  assert.deepEqual(merged.boards.boards[1].pads.filter(({ clipId }) => clipId).map(({ clipId }) => clipId), [secondId]);
});

test('a renamed canonical default retains its stable identity and current label', () => {
  const current = state(collection([board(mainBoardId, 'Renamed board')]));
  const backup = state(collection([board(mainBoardId, 'Main', [assigned(1, secondId, 'Imported')])]));
  const merged = mergePlayBackup(current, backup);
  assert.equal(merged.boards.boards[0].id, mainBoardId);
  assert.equal(merged.boards.boards[0].name, 'Renamed board');
  assert.equal(merged.boards.boards.length, 1);
  assert.equal(merged.boards.boards[0].pads[0].clipId, secondId);
});

test('non-Main board conflict behavior remains: current ID wins and imported choice is remapped', () => {
  const currentBoards = collection([board(firstId, 'Travel', [], { navigation: 'pages' })]);
  const backupBoards = collection([board(firstId, 'Travel', [], { navigation: 'scroll' })]);
  const current = state(currentBoards);
  const backup = state(backupBoards);
  const merged = mergePlayBackup(current, backup);
  assert.equal(merged.boards.boards.length, 2);
  assert.equal(merged.boards.boards[0].id, firstId);
  assert.deepEqual(merged.boards.boards.map(({ navigation }) => navigation), ['pages', 'scroll']);
  assert.notEqual(merged.boards.boards[1].id, firstId);
  assert.equal(mergePlayBackup(merged, backup).boards.boards.length, 2);
});

test('identical non-Main boards inside one backup remain distinct and are skipped on repeat restore', () => {
  const current = state(emptyBoardCollection());
  const backup = state(collection([board(firstId, 'Travel'), board(secondId, 'Travel')]));
  const once = mergePlayBackup(current, backup);
  assert.equal(once.boards.boards.filter(({ name }) => name === 'Travel').length, 2);
  assert.equal(mergePlayBackup(once, backup).boards.boards.filter(({ name }) => name === 'Travel').length, 2);
});

test('partial overlap restores the unmatched identical board and remains idempotent', () => {
  const current = state(collection([board(firstId, 'Travel')]));
  const backup = state(collection([board(secondId, 'Travel'), board(thirdId, 'Travel')]));
  const once = mergePlayBackup(current, backup);
  assert.deepEqual(once.boards.boards.map(({ id }) => id), [firstId, thirdId]);
  assert.deepEqual(mergePlayBackup(once, backup).boards, once.boards);
});

test('reverse-ordered identical backups reserve exact IDs before matching by content', () => {
  const current = state(collection([board(secondId, 'Travel')]));
  const backup = state(collection([board(firstId, 'Travel'), board(secondId, 'Travel')]));
  const once = mergePlayBackup(current, backup);
  assert.deepEqual(once.boards.boards.map(({ id }) => id), [secondId, firstId]);
  assert.equal(mergePlayBackup(once, backup).boards.boards.length, 2);
});

test('manual backup merge preserves valid over-quota library records and placements', () => {
  const clips = Array.from({ length: 101 }, (_, index) => clip(`00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, `Sound ${index + 1}`));
  const pads = Array.from({ length: 51 }, (_, index) => assigned(index + 1, clips[index % clips.length].id, `Pad ${index + 1}`));
  const backupBoards = collection([board(mainBoardId, 'Main Stage', pads), ...Array.from({ length: 100 }, (_, index) => board(padId(index + 20), `Extra ${index}`))]);
  const merged = mergePlayBackup(state(emptyBoardCollection()), state(backupBoards, { clips }));
  assert.equal(merged.clips.length, 101);
  assert.equal(merged.boards.boards.length, 101);
  assert.equal(merged.boards.boards[0].pads.filter(({ clipId }) => clipId !== null).length, 51);
  assert.deepEqual(merged.importedClipIds, clips.map(({ id }) => id));
});

test('manual backup merge accepts more than 1,000 pads and 100 boards without truncating either', () => {
  const fullPads = Array.from({ length: 1_001 }, (_, index) => assigned(index + 1, firstId, `Pad ${index}`));
  const fullBoard = board(mainBoardId, 'Main', fullPads);
  const extraBoards = Array.from({ length: 100 }, (_, index) => board(padId(index + 100), `Board ${index}`));
  const existing = state(collection([fullBoard, ...extraBoards]));
  const backup = state(collection([board(mainBoardId, 'Main', [assigned(2001, secondId, 'Overflow')]), board(thirdId, 'Extra board')]));
  const beforeExisting = structuredClone(existing);
  const beforeBackup = structuredClone(backup);
  const merged = mergePlayBackup(existing, backup);
  assert.equal(merged.boards.boards.length, 102);
  assert.equal(merged.boards.boards[0].pads.length, 1_002);
  assert.deepEqual(existing, beforeExisting);
  assert.deepEqual(backup, beforeBackup);
});

test('current values win clip, presentation, playback and existing layout conflicts', () => {
  const currentBoards = emptyBoardCollection();
  const importedBoards = structuredClone(currentBoards);
  importedBoards.boards[0].navigation = 'scroll';
  const existing = state(currentBoards, { clips: [clip(firstId, 'Current title')], playback: { [firstId]: { gain: 1.4, repeat: 'loop' } }, preferences: prefs('Mint') });
  const backup = state(importedBoards, {
    clips: [clip(firstId, 'Backup title'), clip(secondId, 'New clip')],
    presentations: { [secondId]: { color: '#ff5e68', colorEnd: '#ff172c', colorIndex: 15 } },
    playback: { [firstId]: { gain: 0, repeat: 'three' }, [secondId]: { gain: 2, repeat: 'once' } }, preferences: prefs('Coffee', 16),
  });
  const merged = mergePlayBackup(existing, backup);
  assert.deepEqual(merged.clips.map(({ title }) => title), ['Current title', 'New clip']);
  assert.deepEqual(merged.importedClipIds, [secondId]);
  assert.equal(merged.playback[firstId].gain, 1.4);
  assert.deepEqual(merged.playback[secondId], { gain: 2, repeat: 'once' });
  assert.equal(merged.preferences.appearance, 'Chocolate');
  assert.equal(merged.preferences.nextPadColorIndex, 16);
  assert.deepEqual(merged.presentations[secondId], { color: '#ff5e68', colorEnd: '#ff172c', colorIndex: 15 });
  assert.equal(merged.boards.boards[0].navigation, 'scroll', 'empty current Main adopts imported layout preferences');
  assert.equal(merged.boards.activeBoardId, currentBoards.activeBoardId);
});
