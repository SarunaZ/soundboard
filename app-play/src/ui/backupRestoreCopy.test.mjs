import assert from 'node:assert/strict';
import test from 'node:test';
import { backupRestoreMessage } from './backupRestoreCopy.ts';

const atFreeLimits = { placementsByBoard: { main: 24, second: 24, third: 24 }, boards: 3, librarySounds: 100 };

test('Free restore within limits uses the ordinary success message', () => {
  assert.equal(backupRestoreMessage(atFreeLimits, false), 'Your saved sounds and boards are ready to use.');
});

test('Free restore over any limit explains preserved playback and how to add more', () => {
  assert.match(backupRestoreMessage({ ...atFreeLimits, librarySounds: 101 }, false), /preserved and remains playable/);
  assert.match(backupRestoreMessage({ ...atFreeLimits, librarySounds: 101 }, false), /free up room or explore Stimmyz Pro/);
  assert.match(backupRestoreMessage({ ...atFreeLimits, boards: 4 }, false), /exceeds one or more Free limits/);
  assert.match(backupRestoreMessage({ ...atFreeLimits, placementsByBoard: { main: 27, second: 0 } }, false), /preserved and remains playable/);
});

test('Pro restore does not show a Free limit warning for over-limit content', () => {
  assert.equal(backupRestoreMessage({ ...atFreeLimits, placementsByBoard: { main: 27 }, librarySounds: 101 }, true), 'Your saved sounds and boards are ready to use.');
});
