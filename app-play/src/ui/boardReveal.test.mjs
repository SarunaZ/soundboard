import assert from 'node:assert/strict';
import test from 'node:test';
import { boardRevealPlan } from './boardReveal.ts';

test('pages select the correct page and include Quick add in the FlatList index', () => {
  assert.deepEqual(boardRevealPlan({ padIndex: 11, navigation: 'pages', columns: 3, loadedCount: 11 }), {
    page: 1, loadedCount: 11, rowIndex: 0,
  });
  assert.deepEqual(boardRevealPlan({ padIndex: 15, navigation: 'pages', columns: 4, loadedCount: 15 }), {
    page: 1, loadedCount: 15, rowIndex: 0,
  });
  assert.equal(boardRevealPlan({ padIndex: 14, navigation: 'pages', columns: 4, loadedCount: 15 }).rowIndex, 3);
});

test('scroll mode expands lazy batches to include sounds beyond the initial 15', () => {
  assert.deepEqual(boardRevealPlan({ padIndex: 28, navigation: 'scroll', columns: 4, loadedCount: 15 }), {
    page: 0, loadedCount: 29, rowIndex: 7,
  });
  assert.equal(boardRevealPlan({ padIndex: 14, navigation: 'scroll', columns: 3, loadedCount: 11 }).rowIndex, 5);
});
