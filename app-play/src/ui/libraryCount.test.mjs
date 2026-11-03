import assert from 'node:assert/strict';
import test from 'node:test';
import { formatLibraryCount } from './libraryCount.ts';

test('Free Library counter displays the centralized sound limit', () => {
  assert.equal(formatLibraryCount(100, false), '100 / 100 sounds');
});

test('Pro Library counter reports the sound count without a Free cap', () => {
  assert.equal(formatLibraryCount(100, true), '100 sounds · Pro');
});
