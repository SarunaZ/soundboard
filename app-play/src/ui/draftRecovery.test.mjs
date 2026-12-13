import assert from 'node:assert/strict';
import test from 'node:test';
import { captureProReturn, shouldPromptForHiddenDraft } from './draftRecovery.ts';

test('a hidden draft blocks starting another creation, while visible or absent drafts do not', () => {
  assert.equal(shouldPromptForHiddenDraft(true, true), true);
  assert.equal(shouldPromptForHiddenDraft(true, false), false);
  assert.equal(shouldPromptForHiddenDraft(false, true), false);
});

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
