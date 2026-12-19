import test from 'node:test';
import assert from 'node:assert/strict';
import { clampEnd, clampStart, dragDeltaToTime, handleCenter, positionToTime, timeToPosition } from './waveformLayout.ts';

test('waveform handles remain fully visible at both source boundaries', () => {
  const width = 340;
  assert.equal(handleCenter(timeToPosition(0, 8_000, width), width), 18);
  assert.equal(handleCenter(timeToPosition(8_000, 8_000, width), width), width - 18);
  assert.equal(positionToTime(0, 8_000, width), 0);
  assert.equal(positionToTime(width, 8_000, width), 8_000);
});

test('drag distance maps to source time across the whole waveform', () => {
  const width = 340;
  assert.equal(dragDeltaToTime(width, 8_000, width), 8_000);
  assert.equal(dragDeltaToTime(-width, 8_000, width), -8_000);
});

test('trim handles and playhead line up with the prototype at 390dp', () => {
  const width = 336;
  for (const [time, center] of [[2520, 118], [5000, 207]]) {
    const position = timeToPosition(time, 9350, width);
    assert.equal(Math.round(27 + handleCenter(position, width)), center);
    assert.equal(positionToTime(position, 9350, width), time);
  }
});

test('trim boundaries preserve a positive selection and the 60 second maximum', () => {
  assert.equal(clampStart(-500, 2_000, 100_000), 0);
  assert.equal(clampStart(0, 100_000, 100_000), 40_000);
  assert.equal(clampEnd(100_000, 0, 100_000), 60_000);
  assert.equal(clampEnd(-1, 0, 20_000), 100);
});
