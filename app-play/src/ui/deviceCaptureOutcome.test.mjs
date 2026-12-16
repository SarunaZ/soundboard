import assert from 'node:assert/strict';
import test from 'node:test';
import { getDeviceCaptureIssue } from './deviceCaptureOutcome.ts';

const ready = { sessionId: 'session', state: 'ready', elapsedMs: 200, error: null, result: { uri: 'file:///cache/capture.wav', durationMs: 200, frames: 8820, sampleRate: 44100, channels: 1, peak: 0.1, rms: 0.02, quiet: false } };

test('no-usable-audio failures explain compatible playback and that Stimmyz cannot capture itself', () => {
  const issue = getDeviceCaptureIssue({ ...ready, state: 'failed', result: undefined, error: 'No usable audio was captured; the source may be silent or may restrict playback capture.' });
  assert.equal(issue.kind, 'no-audio');
  assert.match(issue.message, /another app that permits capture/);
  assert.match(issue.message, /Stimmyz cannot record its own audio/);
  assert.equal(issue.canRetryOpening, false);
});

test('empty ready results are no-audio issues, while open errors preserve retry on a ready result', () => {
  const empty = { ...ready, result: { ...ready.result, durationMs: 0, frames: 0 } };
  assert.equal(getDeviceCaptureIssue(empty, 'This recording has no playable audio.').kind, 'no-audio');

  const issue = getDeviceCaptureIssue(ready, new Error('The audio stream could not be opened.'));
  assert.equal(issue.kind, 'error');
  assert.equal(issue.message, 'The audio stream could not be opened.');
  assert.equal(issue.canRetryOpening, true);

  const transientProbeError = getDeviceCaptureIssue(ready, 'This recording has no playable audio.');
  assert.equal(transientProbeError.kind, 'error');
  assert.equal(transientProbeError.canRetryOpening, true);
});

test('other terminal errors retain their accurate message and do not claim a ready result can be reopened', () => {
  const issue = getDeviceCaptureIssue({ ...ready, state: 'failed', result: undefined, error: 'Audio capture read failed (-6).' });
  assert.equal(issue.kind, 'error');
  assert.equal(issue.message, 'Audio capture read failed (-6).');
  assert.equal(issue.canRetryOpening, false);
});
