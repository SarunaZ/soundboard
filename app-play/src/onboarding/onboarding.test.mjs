import test from 'node:test';
import assert from 'node:assert/strict';
import { OnboardingCoordinator } from './finalize.ts';
import { hasCompletedOnboarding } from './storage.ts';

function memory(initial = null) {
  let marker = initial;
  return {
    storage: {
      async readCompletion() { return marker; },
      async writeCompletion(value) { marker = value; },
    },
    read: () => marker,
  };
}

test('welcome is required only when no completed onboarding marker exists', async () => {
  for (const value of [null, {}, { version: 1, completed: false }, 'invalid']) {
    assert.equal(await new OnboardingCoordinator(memory(value).storage).resolveStartup(), 'welcome');
  }
  const priorCompletion = { version: 1, completed: true };
  assert.equal(await new OnboardingCoordinator(memory(priorCompletion).storage).resolveStartup(), 'ready');
});

test('completing welcome persists the existing idempotent marker without consent storage', async () => {
  const local = memory();
  const coordinator = new OnboardingCoordinator(local.storage);
  const [first, duplicate] = await Promise.all([coordinator.finishOnboarding(), coordinator.finishOnboarding()]);
  assert.equal(first.completionSaved, true);
  assert.equal(duplicate.completed, true);
  assert.deepEqual(local.read(), { version: 1, completed: true });
  assert.equal(await new OnboardingCoordinator(local.storage).resolveStartup(), 'ready');
  assert.equal(hasCompletedOnboarding(local.read()), true);
});

test('failed marker write lets this session continue and remains retryable', async () => {
  const local = memory();
  local.storage.writeCompletion = async () => { throw new Error('disk full'); };
  const result = await new OnboardingCoordinator(local.storage).finishOnboarding();
  assert.equal(result.completed, true);
  assert.equal(result.completionSaved, false);
  assert.match(result.message, /may appear again/);
});
