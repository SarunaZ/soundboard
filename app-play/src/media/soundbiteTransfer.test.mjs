import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

import { emptyBoardCollection } from '../data/boardModel.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

async function harness(t, { failCopy = false, failCopyAt = 1, wrongSize = false, failCommit = false, failQuota = false, nativeModule = null } = {}) {
  const temp = await mkdtemp(join(process.env.TEMP ?? process.env.TMP ?? '.', 'play-transfer-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const state = { files: new Map(), selected: null, copyCalls: [], failCopy, failCopyAt, wrongSize, failCommit, failQuota, boards: null, committedBoards: null, pendingTransaction: false, existingClipIds: new Set(), nativeModule, listTransferFiles: undefined, stageTransferAudio: undefined };
  globalThis.__transfer = state;
  const expoPath = join(temp, 'fake-expo.mjs');
  await writeFile(expoPath, `export function requireOptionalNativeModule(){return globalThis.__transfer.nativeModule}`);
  const fsPath = join(temp, 'fake-fs.mjs');
  await writeFile(fsPath, `
const state=globalThis.__transfer;
const join=(a,b)=>String(a).replace(/\\/+$/,'')+'/'+String(b).replace(/^\\//,'');
export class File { constructor(...p){this.uri=p.map(x=>x?.uri??x).reduce((a,b)=>a===undefined?String(b):join(a,b),undefined)} get exists(){return state.files.has(this.uri)} get size(){return state.files.get(this.uri)?.length??null} delete(){state.files.delete(this.uri)} }
`);
  const sharedPath = join(temp, 'folderTransfer.mjs');
  await writeFile(sharedPath, `
const state=globalThis.__transfer;
export async function pickTransferFolder(signal,listTransferFiles){ state.listTransferFiles=listTransferFiles; if(signal?.aborted){const e=new Error('aborted');e.name='AbortError';throw e} return state.selected; }
export async function copyTransferEntry(source,entry,destination,signal,stageTransferAudio){
  state.stageTransferAudio=stageTransferAudio;
  state.copyCalls.push(destination.uri);
  if(state.files.has(destination.uri)) throw new Error('overwrite refused');
  if(signal?.aborted){const e=new Error('aborted');e.name='AbortError';throw e}
  state.files.set(destination.uri, state.wrongSize ? 'bad' : 'a'.repeat(entry.sizeBytes));
  state.onCopied?.();
  await new Promise((resolve)=>setImmediate(resolve));
  if(signal?.aborted || (state.failCopy && state.copyCalls.length===state.failCopyAt)){state.files.delete(destination.uri);const e=new Error(signal?.aborted?'aborted':'corrupt entry CRC');if(signal?.aborted)e.name='AbortError';throw e}
}
`);
  const libraryPath = join(temp, 'library.mjs');
  await writeFile(libraryPath, `
const state=globalThis.__transfer;
export const PLAY_LIBRARY_DIRECTORY={uri:'file:///private/library',create(){}};
export function prepareImportedClips(entries){const additions=entries.filter((entry)=>!state.existingClipIds.has(entry.id));return {entries:additions,skipped:entries.length-additions.length}}
export function commitImportedClips(prepared,options){if(state.failQuota){const e=Error('Free board limit is 3.');e.name='QuotaExceededError';e.kind='boards';throw e}if(state.failCommit){if(options)state.pendingTransaction=true;throw Error('catalog commit failed')}for(const entry of prepared.entries)state.existingClipIds.add(entry.id);if(options)state.committedBoards=options.boards;return {imported:prepared.entries,skipped:prepared.skipped}}
`);
  const boardsPath = join(temp, 'boards.mjs');
  await writeFile(boardsPath, `const state=globalThis.__transfer;export function loadBoards(){return state.boards}`);
  const snapshotPath = join(temp, 'snapshot.mjs');
  await writeFile(snapshotPath, `const state=globalThis.__transfer;export const PLAY_LIBRARY_DIRECTORY={uri:'file:///private/library',create(){}};export function hasPendingSnapshotTransaction(){return state.pendingTransaction}`);
  let source = await readFile(join(root, 'src/media/soundbiteTransfer.ts'), 'utf8');
  source = source.replace("from 'expo'", `from '${pathToFileURL(expoPath).href}'`)
    .replace("from 'expo-file-system'", `from '${pathToFileURL(fsPath).href}'`)
    .replace("from '../../../app-client/src/transfer/folderTransfer'", `from '${pathToFileURL(sharedPath).href}'`)
    .replace("from '../data/library'", `from '${pathToFileURL(libraryPath).href}'`)
    .replace("from '../data/snapshot.ts'", `from '${pathToFileURL(snapshotPath).href}'`)
    .replace("from '../data/boards.ts'", `from '${pathToFileURL(boardsPath).href}'`)
    .replace("from '../data/boardModel.ts'", `from '${pathToFileURL(join(root, 'src/data/boardModel.ts')).href}'`)
    .replace("from './soundbiteTransferBoards.ts'", `from '${pathToFileURL(join(root, 'src/media/soundbiteTransferBoards.ts')).href}'`);
  const modulePath = join(temp, 'soundbiteTransfer.ts');
  await writeFile(modulePath, source);
  return { state, module: await import(pathToFileURL(modulePath).href) };
}

const clip = (id) => ({ id, title: 'Imported', extension: 'wav', durationMs: 1200, createdAt: '2026-10-20T00:00:00.000Z', sizeBytes: 4, crc32: 123 });
const id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const selected = (entries = [clip(id)], boards) => ({ directory: { uri: 'file:///transfer' }, manifest: { format: 'soundboard-transfer', version: boards ? 2 : 1, clips: entries, ...(boards ? { boards } : {}) } });

test('partial copy and catalog failure clean only files created by this import', async (t) => {
  for (const options of [{ failCopy: true, failCopyAt: 2 }, { failCommit: true }]) {
    const h = await harness(t, options);
    const secondId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    h.state.selected = selected([clip(id), clip(secondId)]);
    h.state.files.set('file:///private/library/keep.wav', 'existing');
    await assert.rejects(h.module.importSoundbites(), /CRC|catalog commit/);
    assert.equal(h.state.files.has(`file:///private/library/${id}.wav`), false);
    assert.equal(h.state.files.has(`file:///private/library/${secondId}.wav`), false);
    assert.equal(h.state.files.get('file:///private/library/keep.wav'), 'existing');
  }
});

test('size validation failure removes the incomplete copied file', async (t) => {
  const h = await harness(t, { wrongSize: true });
  h.state.selected = selected();
  await assert.rejects(h.module.importSoundbites(), /size validation/);
  assert.equal(h.state.files.has(`file:///private/library/${id}.wav`), false);
});

test('an existing private destination is never overwritten or removed', async (t) => {
  const h = await harness(t);
  h.state.selected = selected();
  const destination = `file:///private/library/${id}.wav`;
  h.state.files.set(destination, 'orphan bytes');
  await assert.rejects(h.module.importSoundbites(), /already exists/);
  assert.equal(h.state.files.get(destination), 'orphan bytes');
  assert.deepEqual(h.state.copyCalls, []);
});

test('abort between entries removes earlier copied files and leaves private files intact', async (t) => {
  const h = await harness(t);
  const secondId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  h.state.selected = selected([clip(id), clip(secondId)]);
  h.state.files.set('file:///private/library/keep.wav', 'keep');
  const controller = new AbortController();
  h.state.onCopied = () => controller.abort();
  const copy = h.module.importSoundbites(controller.signal);
  await assert.rejects(copy, (error) => error.name === 'AbortError');
  assert.equal(h.state.files.has(`file:///private/library/${id}.wav`), false);
  assert.equal(h.state.files.get('file:///private/library/keep.wav'), 'keep');
});

test('v2 transfer restores mixed pad layouts in order, keeps current boards, and maps an active board', async (t) => {
  const h = await harness(t);
  const current = emptyBoardCollection();
  h.state.boards = current;
  const importedId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const reusedId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  h.state.existingClipIds.add(reusedId);
  const boardId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const activeId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
  const saved = {
    version: 1, activeBoardId: activeId, boards: [
      { id: boardId, name: 'Restored first', pads: [
        { id: '11111111-1111-4111-8111-111111111111', clipId: null },
        { id: '22222222-2222-4222-8222-222222222222', clipId: reusedId, label: 'Existing clip', color: '#abcdef' },
        { id: '33333333-3333-4333-8333-333333333333', clipId: importedId, label: 'New clip', color: '#123456' },
      ], pageIndex: 5, grid: '3x4', navigation: 'scroll', scrollbarSide: 'left', allowOverlap: true },
      { id: activeId, name: 'Restored active', pads: [{ id: '44444444-4444-4444-8444-444444444444', clipId: null }], pageIndex: 1, grid: '4x4', navigation: 'pages', scrollbarSide: 'right', allowOverlap: false },
    ],
  };
  h.state.selected = selected([clip(importedId), clip(reusedId)], saved);

  const result = await h.module.importSoundbites();

  assert.deepEqual(result, { imported: 1, skipped: 1, boardsAdded: 2 });
  assert.deepEqual(h.state.committedBoards.boards.map(({ name }) => name), ['Main Stage', 'Restored first', 'Restored active']);
  assert.equal(h.state.committedBoards.activeBoardId, activeId);
  assert.deepEqual(h.state.committedBoards.boards[1], saved.boards[0]);
  assert.equal(h.state.copyCalls.length, 1, 'audio for an existing clip is skipped while its board assignment is restored');
});

test('repeated v2 transfer deduplicates boards by content and remaps an ID conflict', async (t) => {
  const h = await harness(t);
  const current = emptyBoardCollection();
  h.state.boards = current;
  const importedId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const conflict = {
    id: current.activeBoardId, name: 'Restored', pads: [{ id: '11111111-1111-4111-8111-111111111111', clipId: importedId }],
    pageIndex: 0, grid: '4x4', navigation: 'pages', scrollbarSide: 'right', allowOverlap: false,
  };
  const saved = { version: 1, activeBoardId: conflict.id, boards: [conflict] };
  h.state.selected = selected([clip(importedId)], saved);
  const first = await h.module.importSoundbites();
  assert.equal(first.boardsAdded, 1);
  const firstBoards = h.state.committedBoards;
  assert.notEqual(firstBoards.activeBoardId, conflict.id);

  h.state.boards = firstBoards;
  h.state.selected = selected([clip(importedId)], saved);
  const second = await h.module.importSoundbites();
  assert.deepEqual(second, { imported: 0, skipped: 1, boardsAdded: 0 });
  assert.equal(h.state.committedBoards.boards.length, firstBoards.boards.length);
  assert.equal(h.state.committedBoards.activeBoardId, firstBoards.activeBoardId);
});

test('Free v2 board quota is validated before audio copies begin', async (t) => {
  const h = await harness(t);
  const boards = Array.from({ length: 100 }, (_, index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    name: `Board ${index}`, pads: [], pageIndex: 0, grid: '4x4', navigation: 'pages', scrollbarSide: 'right', allowOverlap: false,
  }));
  h.state.boards = { version: 1, activeBoardId: boards[0].id, boards: [boards[0], { ...boards[0], id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'Another existing board' }] };
  h.state.selected = selected([clip(id)], { version: 1, activeBoardId: boards[0].id, boards });
  await assert.rejects(h.module.importSoundbites(), /Free boards limit is 3/);
  assert.deepEqual(h.state.copyCalls, []);
});

test('failed v2 commit retains copied audio when a durable transaction journal is pending', async (t) => {
  const h = await harness(t, { failCommit: true });
  h.state.boards = emptyBoardCollection();
  const importedId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const restored = { version: 1, activeBoardId: importedId, boards: [{ id: importedId, name: 'Restored', pads: [], pageIndex: 0, grid: '4x4', navigation: 'pages', scrollbarSide: 'right', allowOverlap: false }] };
  h.state.selected = selected([clip(importedId)], restored);
  await assert.rejects(h.module.importSoundbites(), /catalog commit failed/);
  assert.equal(h.state.files.has(`file:///private/library/${importedId}.wav`), true);
});

test('v2 quota race failure cleans copied files when no transaction journal was committed', async (t) => {
  const h = await harness(t, { failQuota: true });
  h.state.boards = emptyBoardCollection();
  const importedId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const restored = { version: 1, activeBoardId: importedId, boards: [{ id: importedId, name: 'Restored', pads: [], pageIndex: 0, grid: '4x4', navigation: 'pages', scrollbarSide: 'right', allowOverlap: false }] };
  h.state.selected = selected([clip(importedId)], restored);
  await assert.rejects(h.module.importSoundbites(), (error) => error.name === 'QuotaExceededError');
  assert.equal(h.state.pendingTransaction, false);
  assert.equal(h.state.files.has(`file:///private/library/${importedId}.wav`), false);
});

test('passes native SAF child listing to the transfer picker without collapsing duplicate names', async (t) => {
  const treeUri = 'content://com.android.providers.downloads.documents/tree/downloads';
  const listed = [
    { uri: `${treeUri}/document/42`, name: 'Soundboard-transfer' },
    { uri: `${treeUri}/document/43`, name: 'Soundboard-transfer' },
  ];
  const seen = [];
  const h = await harness(t, { nativeModule: { async listTransferFiles(uri) { seen.push(uri); return listed; } } });
  h.state.selected = selected();
  await h.module.importSoundbites();

  assert.equal(typeof h.state.listTransferFiles, 'function');
  assert.deepEqual(await h.state.listTransferFiles(treeUri), listed);
  assert.deepEqual(seen, [treeUri]);
});

test('passes native cache staging to transfer copy and preserves URI and declared size', async (t) => {
  const calls = [];
  const h = await harness(t, { nativeModule: {
    async listTransferFiles() { return []; },
    async stageTransferAudio(uri, expectedSize) { calls.push([uri, expectedSize]); return 'file:///cache/staged-transfer.audio'; },
  } });
  h.state.selected = selected();
  await h.module.importSoundbites();

  assert.equal(typeof h.state.stageTransferAudio, 'function');
  assert.equal(await h.state.stageTransferAudio('content://provider/tree/downloads/document/clip.wav', 4), 'file:///cache/staged-transfer.audio');
  assert.deepEqual(calls, [['content://provider/tree/downloads/document/clip.wav', 4]]);
});
