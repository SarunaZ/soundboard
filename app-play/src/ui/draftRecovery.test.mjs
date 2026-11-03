import assert from 'node:assert/strict';
import test from 'node:test';
import { captureProReturn } from './draftRecovery.ts';

test('opening Pro from a visible draft hides it and records its Library return route', () => {
  assert.deepEqual(captureProReturn({ page: 'library', settingsVisible: false, hasDraft: true, draftHidden: false }), {
    page: 'library', settingsVisible: false, resumeDraft: true,
  });
});

test('opening Pro while managing Library keeps the draft hidden on return', () => {
  assert.deepEqual(captureProReturn({ page: 'library', settingsVisible: false, hasDraft: true, draftHidden: true }), {
    page: 'library', settingsVisible: false, resumeDraft: false,
  });
});

test('opening Pro from Settings restores Settings without resuming an unrelated draft', () => {
  assert.deepEqual(captureProReturn({ page: 'library', settingsVisible: true, hasDraft: true, draftHidden: true }), {
    page: 'library', settingsVisible: true, resumeDraft: false,
  });
});
