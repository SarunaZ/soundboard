import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECORDING_RIGHTS_VERSION,
  createRecordingRightsStorage,
  RecordingCommandGate,
  RecordingRightsCoordinator,
  hasRecordingRightsAcknowledgment,
} from './recordingRights.ts';

function memoryStorage(initial = null) {
  let value = initial;
  return {
    async readAcknowledgment() { return value; },
    async writeAcknowledgment(next) { value = structuredClone(next); },
    get value() { return value; },
  };
}

test('fresh install gates both recording routes and decline starts neither', async () => {
  for (const action of ['record', 'device-audio']) {
    const storage = memoryStorage();
    const gate = new RecordingCommandGate(new RecordingRightsCoordinator(storage));
    assert.deepEqual(await gate.request(action), { type: 'acknowledge' });
    assert.deepEqual(gate.decline(), { type: 'declined' });
    assert.deepEqual(await gate.request(action), { type: 'acknowledge' });
    assert.equal(storage.value, null);
  }
});

test('accepted acknowledgment persists across coordinator instances and authorizes either route', async () => {
  const storage = memoryStorage();
  const gate = new RecordingCommandGate(new RecordingRightsCoordinator(storage));
  assert.deepEqual(await gate.request('record'), { type: 'acknowledge' });
  assert.equal(await gate.accept(), 'record');
  assert.deepEqual(storage.value, { version: RECORDING_RIGHTS_VERSION, acknowledged: true });
  const afterRestart = new RecordingCommandGate(new RecordingRightsCoordinator(storage));
  assert.deepEqual(await afterRestart.request('device-audio'), { type: 'start', action: 'device-audio' });
});

test('existing local acknowledgment remains valid when its label is cleaned up', async () => {
  const storage = memoryStorage({ version: 'qa-draft-2026-11-04', acknowledged: true });
  assert.equal(hasRecordingRightsAcknowledgment(storage.value, 'published-terms-v1'), false);
  const gate = new RecordingCommandGate(new RecordingRightsCoordinator(storage));
  assert.deepEqual(await gate.request('record'), { type: 'start', action: 'record' });
  await new RecordingRightsCoordinator(storage).accept();
  assert.deepEqual(storage.value, { version: RECORDING_RIGHTS_VERSION, acknowledged: true });
});

test('changing the required terms version prompts again', async () => {
  const storage = memoryStorage({ version: RECORDING_RIGHTS_VERSION, acknowledged: true });
  const oldPolicy = new RecordingRightsCoordinator(storage, RECORDING_RIGHTS_VERSION);
  assert.equal(await oldPolicy.isAcknowledged(), true);
  const revisedPolicy = new RecordingCommandGate(new RecordingRightsCoordinator(storage, 'terms-v1'));
  assert.deepEqual(await revisedPolicy.request('record'), { type: 'acknowledge' });
});

test('malformed or prior-version values are not acknowledgments', () => {
  assert.equal(hasRecordingRightsAcknowledgment({ version: 'old', acknowledged: true }), false);
  assert.equal(hasRecordingRightsAcknowledgment({ version: RECORDING_RIGHTS_VERSION, acknowledged: true, userId: 'x' }), false);
  assert.equal(hasRecordingRightsAcknowledgment({ version: RECORDING_RIGHTS_VERSION, acknowledged: false }), false);
});

test('write failure never authorizes the pending recording command', async () => {
  const storage = {
    async readAcknowledgment() { return null; },
    async writeAcknowledgment() { throw new Error('disk full'); },
  };
  const gate = new RecordingCommandGate(new RecordingRightsCoordinator(storage));
  assert.deepEqual(await gate.request('device-audio'), { type: 'acknowledge' });
  await assert.rejects(() => gate.accept(), /disk full/);
  assert.equal(await new RecordingRightsCoordinator(storage).isAcknowledged(), false);
});

test('dismissal while acceptance is saving cannot resume the queued capture', async () => {
  let releaseWrite;
  const storage = {
    async readAcknowledgment() { return null; },
    async writeAcknowledgment() { await new Promise((resolve) => { releaseWrite = resolve; }); },
  };
  const gate = new RecordingCommandGate(new RecordingRightsCoordinator(storage));
  assert.deepEqual(await gate.request('record'), { type: 'acknowledge' });
  const acceptance = gate.accept();
  gate.decline();
  releaseWrite();
  assert.equal(await acceptance, null);
});

test('device storage persists an atomic local marker outside exported library data', async () => {
  const files = new Map();
  const directories = new Set();
  class Directory {
    constructor(parent, name) { this.path = `${parent}/${name}`; }
    get exists() { return directories.has(this.path); }
    create() { directories.add(this.path); }
  }
  class File {
    constructor(parent, name) { this.path = `${parent.path}/${name}`; this.name = name; }
    get exists() { return files.has(this.path); }
    textSync() { return files.get(this.path); }
    create() { files.set(this.path, ''); }
    write(contents) { files.set(this.path, contents); }
    moveSync(target) { files.set(target.path, files.get(this.path)); files.delete(this.path); }
  }
  const storage = createRecordingRightsStorage({ Directory, File, Paths: { document: 'private-document' } });
  assert.equal(await storage.readAcknowledgment(), null);
  await storage.writeAcknowledgment({ version: RECORDING_RIGHTS_VERSION, acknowledged: true });
  assert.deepEqual(await storage.readAcknowledgment(), { version: RECORDING_RIGHTS_VERSION, acknowledged: true });
  assert.deepEqual([...files.keys()], ['private-document/recording-rights/acknowledgment.json']);
});
