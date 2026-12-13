import { Directory, File, FileMode } from 'expo-file-system';
import { StorageAccessFramework } from 'expo-file-system/legacy';
type AudioExtension = 'mp3' | 'm4a' | 'wav' | 'aac';
type SavedClip = { id: string; title: string; durationMs: number; createdAt: string; extension?: AudioExtension };

export const TRANSFER_MANIFEST_NAME = 'manifest.json';
export const MAX_TRANSFER_CLIPS = 1_000;
export const MAX_TRANSFER_FILE_BYTES = 32 * 1024 * 1024;
export const MAX_TRANSFER_BYTES = 512 * 1024 * 1024;
export const MAX_TRANSFER_MANIFEST_BYTES = 1024 * 1024;
export const TRANSFER_CHUNK_BYTES = 64 * 1024;

const EXTENSIONS = new Set<AudioExtension>(['mp3', 'm4a', 'wav', 'aac']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CRC = new Uint32Array(256);
for (let i = 0; i < CRC.length; i++) {
  let n = i;
  for (let bit = 0; bit < 8; bit++) n = (n & 1) ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  CRC[i] = n >>> 0;
}

export type TransferClip = SavedClip & { uri: string; missing: boolean };
export type TransferManifestEntry = SavedClip & { extension: AudioExtension; sizeBytes: number; crc32: number };
export interface TransferBoardPad { id: string; clipId: string | null; label?: string; color?: string }
export interface TransferBoard {
  id: string; name: string; pads: TransferBoardPad[]; pageIndex: number;
  grid: '3x4' | '4x4'; navigation: 'pages' | 'scroll';
  scrollbarSide: 'left' | 'right'; allowOverlap: boolean;
}
export interface TransferBoardCollection { version: 1; activeBoardId: string; boards: TransferBoard[] }
export interface TransferManifestV1 { format: 'soundboard-transfer'; version: 1; clips: TransferManifestEntry[] }
export interface TransferManifestV2 extends Omit<TransferManifestV1, 'version'> { version: 2; boards: TransferBoardCollection }
export type TransferManifest = TransferManifestV1 | TransferManifestV2;
export interface TransferFileReference { uri: string; name: string }
export type ListTransferFiles = (treeUri: string) => Promise<TransferFileReference[]>;
export type StageTransferAudio = (uri: string, expectedSize: number) => Promise<string>;
export interface TransferFileIndex { filesByName: Map<string, string>; duplicateNames: Set<string> }
export interface TransferSource { directory: Directory; manifest: TransferManifest; fileIndex?: TransferFileIndex }

export interface LegacyBoardAssignments { version: 1; slots: (string | null)[]; order?: number[] }

/** Convert Dev's stable slot assignments into one Play-compatible board. */
export function legacyBoardForTransfer(assignments: LegacyBoardAssignments, clipIds: Iterable<string>): TransferBoardCollection {
  if (!assignments || assignments.version !== 1 || !Array.isArray(assignments.slots) || assignments.slots.length < 1 || assignments.slots.length > 1000 ||
      assignments.slots.some((id) => id !== null && (typeof id !== 'string' || !UUID.test(id)))) {
    throw new Error('The on-device board assignments are invalid.');
  }
  const allowed = new Set(clipIds);
  const order = assignments.order ?? [];
  if (!Array.isArray(order) || order.some((index) => !Number.isInteger(index) || index < 0 || index >= assignments.slots.length) || new Set(order).size !== order.length) {
    throw new Error('The on-device board assignments contain an invalid visual order.');
  }
  const listed = new Set(order);
  const visualOrder = [...order, ...assignments.slots.map((_, index) => index).filter((index) => !listed.has(index))];
  return {
    version: 1,
    activeBoardId: '00000000-0000-4000-8001-000000000001',
    boards: [{
      id: '00000000-0000-4000-8001-000000000001', name: 'Soundboard',
      pads: visualOrder.map((slotIndex) => {
        const clipId = assignments.slots[slotIndex];
        return { id: `00000000-0000-4000-8002-${String(slotIndex + 1).padStart(12, '0')}`, clipId: clipId !== null && allowed.has(clipId) ? clipId : null };
      }),
      pageIndex: 0, grid: '4x4', navigation: 'scroll', scrollbarSide: 'right', allowOverlap: false,
    }],
  };
}

type Handle = { readBytes(length: number): Uint8Array; writeBytes(bytes: Uint8Array): void; close(): void };
type TransferFile = {
  uri: string; name: string; size: number; exists: boolean;
  text(): Promise<string>; write(contents: string | Uint8Array): void;
  create(): void; delete(): void; open(mode?: FileMode): Handle;
};
type TransferDirectory = {
  uri: string; name: string; exists: boolean;
  list(): Array<TransferFile | TransferDirectory>;
  createDirectory(name: string): TransferDirectory;
  createFile(name: string, mimeType: string | null): TransferFile;
  delete(): void;
};

function assertNotAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) return;
  const error = new Error('Folder transfer was cancelled.');
  error.name = 'AbortError';
  throw error;
}

function isPickerCancelled(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const value = error as { name?: unknown; code?: unknown; message?: unknown };
  if (value.code === 'ERR_PICKER_CANCELLED' || value.code === 'ERR_PICKING_CANCELLED' ||
      value.name === 'PickerCancelledException' || value.name === 'FilePickingCancelledException' || value.name === 'PickingCancelledException') return true;
  return typeof value.message === 'string' &&
    /(?:the file picker|file picking) was cancelled by the user/i.test(value.message);
}

function isUnregisteredDirectoryPicker(error: unknown): boolean {
  return !!error && typeof error === 'object' &&
    typeof (error as { message?: unknown }).message === 'string' &&
    (error as { message: string }).message.includes('Attempting to launch an unregistered ActivityResultLauncher');
}

async function pickDirectory(): Promise<Directory | null> {
  try {
    return await Directory.pickDirectoryAsync();
  } catch (error) {
    if (isPickerCancelled(error)) return null;
    // Expo's Android directory picker can retain a stale ActivityResultLauncher
    // after the host activity has been recreated. Fall back only for that
    // known lifecycle error; unrelated picker failures should remain visible.
    if (!isUnregisteredDirectoryPicker(error)) throw error;
  }

  let permission;
  try {
    permission = await StorageAccessFramework.requestDirectoryPermissionsAsync();
  } catch (error) {
    if (isPickerCancelled(error)) return null;
    throw error;
  }
  if (!permission.granted) return null;
  const directory = new Directory(permission.directoryUri);
  if (!directory.exists) throw new Error('The selected transfer folder is no longer available.');
  return directory;
}

function crcUpdate(crc: number, bytes: Uint8Array): number {
  let value = crc;
  for (const byte of bytes) value = CRC[(value ^ byte) & 0xff] ^ (value >>> 8);
  return value >>> 0;
}

function hasHeader(extension: AudioExtension, b: Uint8Array): boolean {
  const text = (start: number, expected: string) => expected.split('').every((char, index) => b[start + index] === char.charCodeAt(0));
  if (extension === 'wav') return b.length >= 12 && text(0, 'RIFF') && text(8, 'WAVE');
  if (extension === 'm4a') return b.length >= 8 && text(4, 'ftyp');
  if (extension === 'mp3') return b.length >= 3 && (text(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));
  return b.length >= 2 && b[0] === 0xff && (b[1] & 0xf6) === 0xf0;
}

function assertExtension(value: unknown): asserts value is AudioExtension {
  if (typeof value !== 'string' || !EXTENSIONS.has(value as AudioExtension)) throw new Error('The transfer manifest contains an unsupported audio extension.');
}

function validateSavedClips(clips: unknown[]): SavedClip[] {
  const ids = new Set<string>();
  return clips.map((raw, index) => {
    if (!raw || typeof raw !== 'object') throw new Error(`Transfer clip ${index + 1} is invalid.`);
    const item = raw as Record<string, unknown>;
    if (typeof item.id !== 'string' || !UUID.test(item.id)) throw new Error(`Transfer clip ${index + 1} has an invalid ID.`);
    if (ids.has(item.id)) throw new Error('The transfer manifest contains duplicate IDs.');
    ids.add(item.id);
    if (typeof item.title !== 'string' || !item.title.trim() || item.title.length > 100 ||
        typeof item.durationMs !== 'number' || !Number.isInteger(item.durationMs) || item.durationMs <= 0 || item.durationMs > 60_000 ||
        typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt))) {
      throw new Error(`Transfer clip ${index + 1} has invalid metadata.`);
    }
    const extension = item.extension === undefined ? 'm4a' : item.extension;
    assertExtension(extension);
    return { id: item.id, title: item.title, durationMs: item.durationMs, createdAt: item.createdAt, extension };
  });
}

function validateBoards(value: unknown, clipIds: Set<string>): TransferBoardCollection {
  if (!value || typeof value !== 'object') throw new Error('The transfer board collection is unreadable.');
  const row = value as Record<string, unknown>;
  if (row.version !== 1 || !Array.isArray(row.boards) || row.boards.length < 1 || row.boards.length > 100) throw new Error('The transfer board collection has an unsupported format.');
  const boardIds = new Set<string>();
  const boards = row.boards.map((raw, boardIndex): TransferBoard => {
    if (!raw || typeof raw !== 'object') throw new Error(`Transfer board ${boardIndex + 1} is invalid.`);
    const board = raw as Record<string, unknown>;
    if (typeof board.id !== 'string' || !UUID.test(board.id) || typeof board.name !== 'string' || !board.name.trim() || board.name.length > 40 || !Array.isArray(board.pads)) throw new Error(`Transfer board ${boardIndex + 1} is invalid.`);
    if (boardIds.has(board.id)) throw new Error('The transfer board collection contains duplicate board IDs.');
    boardIds.add(board.id);
    if (board.pads.length > 1000) throw new Error(`Transfer board ${boardIndex + 1} can contain up to 1,000 pads.`);
    const padIds = new Set<string>();
    const pads = board.pads.map((rawPad, padIndex): TransferBoardPad => {
      if (!rawPad || typeof rawPad !== 'object') throw new Error(`Transfer board ${boardIndex + 1}, pad ${padIndex + 1} is invalid.`);
      const pad = rawPad as Record<string, unknown>;
      if (typeof pad.id !== 'string' || !UUID.test(pad.id) || (pad.clipId !== null && (typeof pad.clipId !== 'string' || !UUID.test(pad.clipId)))) throw new Error(`Transfer board ${boardIndex + 1}, pad ${padIndex + 1} has an invalid ID.`);
      if (padIds.has(pad.id)) throw new Error(`Transfer board ${boardIndex + 1} has duplicate pad IDs.`);
      padIds.add(pad.id);
      if (pad.clipId !== null && !clipIds.has(pad.clipId)) throw new Error(`Transfer board ${boardIndex + 1}, pad ${padIndex + 1} refers to a soundbite that is not included in this transfer.`);
      if (pad.label !== undefined && (typeof pad.label !== 'string' || !pad.label.trim() || pad.label.length > 100)) throw new Error(`Transfer board ${boardIndex + 1}, pad ${padIndex + 1} has an invalid label.`);
      if (pad.color !== undefined && (typeof pad.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(pad.color))) throw new Error(`Transfer board ${boardIndex + 1}, pad ${padIndex + 1} has an invalid color.`);
      return { id: pad.id, clipId: pad.clipId as string | null, ...(pad.label === undefined ? {} : { label: pad.label }), ...(pad.color === undefined ? {} : { color: pad.color }) };
    });
    if (typeof board.pageIndex !== 'number' || !Number.isInteger(board.pageIndex) || board.pageIndex < 0 || board.pageIndex > 1000) throw new Error(`Transfer board ${boardIndex + 1} has an invalid page index.`);
    if (board.grid !== '3x4' && board.grid !== '4x4') throw new Error(`Transfer board ${boardIndex + 1} has an invalid grid size.`);
    if (board.navigation !== 'pages' && board.navigation !== 'scroll') throw new Error(`Transfer board ${boardIndex + 1} has an invalid navigation mode.`);
    if (board.scrollbarSide !== 'left' && board.scrollbarSide !== 'right') throw new Error(`Transfer board ${boardIndex + 1} has an invalid scrollbar side.`);
    if (typeof board.allowOverlap !== 'boolean') throw new Error(`Transfer board ${boardIndex + 1} has an invalid overlap preference.`);
    return { id: board.id, name: board.name, pads, pageIndex: board.pageIndex, grid: board.grid, navigation: board.navigation, scrollbarSide: board.scrollbarSide, allowOverlap: board.allowOverlap };
  });
  if (typeof row.activeBoardId !== 'string' || !boards.some(({ id }) => id === row.activeBoardId)) throw new Error('The transfer board collection has an invalid active board.');
  return { version: 1, activeBoardId: row.activeBoardId, boards };
}

function assertFileSize(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || value > MAX_TRANSFER_FILE_BYTES) {
    throw new Error(`${label} must be between 1 byte and 32 MiB.`);
  }
  return value;
}

function validateManifest(value: unknown): TransferManifest {
  if (!value || typeof value !== 'object') throw new Error('The transfer manifest is unreadable.');
  const row = value as Record<string, unknown>;
  if (row.format !== 'soundboard-transfer' || (row.version !== 1 && row.version !== 2) || !Array.isArray(row.clips) || (row.version === 2 && !row.boards)) throw new Error('The selected folder does not contain a supported Soundboard transfer.');
  if (row.clips.length === 0) throw new Error('The selected Soundboard transfer is empty.');
  if (row.clips.length > MAX_TRANSFER_CLIPS) throw new Error(`Transfers can contain up to ${MAX_TRANSFER_CLIPS} clips.`);
  const entries: TransferManifestEntry[] = [];
  let total = 0;
  for (const [index, raw] of row.clips.entries()) {
    if (!raw || typeof raw !== 'object') throw new Error(`Transfer clip ${index + 1} is invalid.`);
    const item = raw as Record<string, unknown>;
    assertExtension(item.extension);
    if (typeof item.id !== 'string' || !UUID.test(item.id)) throw new Error(`Transfer clip ${index + 1} has an invalid ID.`);
    const sizeBytes = assertFileSize(item.sizeBytes, `Transfer clip ${index + 1}`);
    if (typeof item.crc32 !== 'number' || !Number.isInteger(item.crc32) || item.crc32 < 0 || item.crc32 > 0xffffffff) throw new Error(`Transfer clip ${index + 1} has an invalid checksum.`);
    total += sizeBytes;
    if (total > MAX_TRANSFER_BYTES) throw new Error('The transfer is larger than 512 MiB.');
    entries.push({ id: item.id, title: item.title as string, durationMs: item.durationMs as number, createdAt: item.createdAt as string, extension: item.extension, sizeBytes, crc32: item.crc32 });
  }
  const metadata = validateSavedClips(entries);
  const manifestClips = metadata.map((clip, i) => ({ ...clip, extension: entries[i].extension, sizeBytes: entries[i].sizeBytes, crc32: entries[i].crc32 }));
  if (row.version === 1) return { format: 'soundboard-transfer', version: 1, clips: manifestClips };
  return { format: 'soundboard-transfer', version: 2, clips: manifestClips, boards: validateBoards(row.boards, new Set(manifestClips.map(({ id }) => id))) };
}

function indexTransferFiles(directory: TransferDirectory, resolvedFiles?: TransferFileReference[]): TransferFileIndex {
  const files = resolvedFiles ?? directory.list()
    .filter((item) => !('list' in item))
    .map((item) => ({ uri: item.uri, name: item.name }));
  const filesByName = new Map<string, string>();
  const duplicateNames = new Set<string>();
  for (const file of files) {
    if (!file || typeof file.uri !== 'string' || !file.uri || typeof file.name !== 'string' || !file.name) {
      throw new Error('The selected folder contains an invalid file entry.');
    }
    if (filesByName.has(file.name)) duplicateNames.add(file.name);
    else filesByName.set(file.name, file.uri);
  }
  return { filesByName, duplicateNames };
}

function fileIn(index: TransferFileIndex, name: string): TransferFile | undefined {
  if (index.duplicateNames.has(name)) throw new Error(`The selected folder contains duplicate files named ${name}.`);
  const uri = index.filesByName.get(name);
  return uri ? new File(uri) as unknown as TransferFile : undefined;
}

function assertUniqueFileNames(index: TransferFileIndex): void {
  const duplicateName = index.duplicateNames.values().next().value;
  if (duplicateName !== undefined) throw new Error(`The selected folder contains duplicate files named ${duplicateName}.`);
}

function createExportFolder(parent: TransferDirectory): TransferDirectory {
  for (let tries = 0; tries < 5; tries++) {
    const name = `Soundboard-transfer-${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
    // SAF providers can have their own collision behavior. Skip names already
    // visible in the selected folder before asking the provider to create one.
    if (parent.list().some((item) => item.name === name)) continue;
    try { return parent.createDirectory(name); }
    catch (error) {
      if (!parent.list().some((item) => item.name === name && 'list' in item)) throw error;
    }
  }
  throw new Error('Could not create a unique transfer folder. Try again.');
}

async function copyAndVerify(source: TransferFile, destination: TransferFile, expectedSize: number, expectedCrc?: number, signal?: AbortSignal, destinationCreated = false): Promise<number> {
  if (!source.exists || source.size !== expectedSize) throw new Error('A transfer audio file is missing or has changed size.');
  if (destinationCreated ? !destination.exists : destination.exists) throw new Error('A transfer destination file already exists or could not be created.');
  if (!destinationCreated) destination.create();
  let reader: Handle | undefined;
  let writer: Handle | undefined;
  let failure: unknown;
  let actualCrc = 0;
  try {
    reader = source.open(FileMode.ReadOnly);
    writer = destination.open(FileMode.WriteOnly);
    let remaining = expectedSize;
    let crc = 0xffffffff;
    let prefix = new Uint8Array(0);
    let chunks = 0;
    while (remaining > 0) {
      assertNotAborted(signal);
      const chunk = reader.readBytes(Math.min(TRANSFER_CHUNK_BYTES, remaining));
      if (chunk.length === 0) throw new Error('The audio copy ended before the complete file was written.');
      if (chunk.length > remaining) throw new Error('The audio file changed while it was being copied.');
      if (prefix.length < 12) {
        const combined = new Uint8Array(Math.min(12, prefix.length + chunk.length));
        combined.set(prefix);
        combined.set(chunk.subarray(0, combined.length - prefix.length), prefix.length);
        prefix = combined;
      }
      writer.writeBytes(chunk);
      crc = crcUpdate(crc, chunk);
      remaining -= chunk.length;
      // Yield often enough for cancellation and app lifecycle events to run
      // during a single large audio file.
      chunks += 1;
      if (chunks % 16 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    assertNotAborted(signal);
    const extension = destination.name.slice(destination.name.lastIndexOf('.') + 1) as AudioExtension;
    if (!hasHeader(extension, prefix)) throw new Error(`The audio file header does not match .${extension}.`);
    if (reader.readBytes(1).length !== 0) throw new Error('The audio file changed while it was being copied.');
    actualCrc = (crc ^ 0xffffffff) >>> 0;
    reader.close();
    reader = undefined;
    writer.close();
    writer = undefined;
    if (expectedCrc !== undefined && actualCrc !== expectedCrc) throw new Error('The audio file checksum does not match the transfer manifest.');
    if (!destination.exists || destination.size !== expectedSize) throw new Error('The audio copy was truncated or incomplete.');
  } catch (error) {
    failure = error;
  } finally {
    try { reader?.close(); } catch (error) { failure ??= error; }
    try { writer?.close(); } catch (error) { failure ??= error; }
  }
  if (failure !== undefined) {
    if (destination.exists) {
      try { destination.delete(); } catch { /* Keep the copy error as the useful failure. */ }
    }
    throw failure;
  }
  return actualCrc;
}

function preflight(clips: TransferClip[]): Array<{ clip: TransferClip; file: File; sizeBytes: number }> {
  if (!Array.isArray(clips) || clips.length === 0) throw new Error('There are no saved clips to transfer.');
  if (clips.length > MAX_TRANSFER_CLIPS) throw new Error(`Transfers can contain up to ${MAX_TRANSFER_CLIPS} clips.`);
  const metadata = validateSavedClips(clips);
  let total = 0;
  return clips.map((clip, index) => {
    if (clip.missing) throw new Error(`“${clip.title}” is missing from this phone and cannot be transferred.`);
    const file = new File(clip.uri);
    if (!file.exists) throw new Error(`“${clip.title}” is missing from this phone and cannot be transferred.`);
    const sizeBytes = assertFileSize(file.size, `Clip ${index + 1}`);
    total += sizeBytes;
    if (total > MAX_TRANSFER_BYTES) throw new Error('The library selection is larger than 512 MiB.');
    return { clip: { ...metadata[index], ...clip }, file, sizeBytes };
  });
}

/** Export all saved clips into one new child folder under a user-selected parent. */
export async function exportClipsToFolder(clips: TransferClip[], signal?: AbortSignal, boards?: unknown): Promise<{ count: number; folderUri: string } | null> {
  assertNotAborted(signal);
  const firstCheck = preflight(clips);
  // Snapshot board state before showing the picker so later edits cannot produce
  // a layout that does not match the copied clips or current assignments.
  const boardSnapshot = boards === undefined ? undefined : validateBoards(JSON.parse(JSON.stringify(boards)), new Set(firstCheck.map(({ clip }) => clip.id)));
  let parent: Directory;
  try { parent = await Directory.pickDirectoryAsync(); }
  catch (error) { if (isPickerCancelled(error)) return null; throw error; }
  assertNotAborted(signal);
  const prepared = preflight(clips);
  if (prepared.some((item, index) => item.sizeBytes !== firstCheck[index].sizeBytes || item.file.uri !== firstCheck[index].file.uri)) throw new Error('The Library changed while the folder picker was open. Try again.');
  const folder = createExportFolder(parent as unknown as TransferDirectory);
  try {
    const entries: TransferManifestEntry[] = [];
    for (const { clip, file, sizeBytes } of prepared) {
      assertNotAborted(signal);
      const extension = (clip.extension ?? 'm4a') as AudioExtension;
      const output = (folder as unknown as TransferDirectory).createFile(`${clip.id}.${extension}`, 'application/octet-stream');
      const crc32 = await copyAndVerify(file as unknown as TransferFile, output, sizeBytes, undefined, signal, true);
      entries.push({ id: clip.id, title: clip.title, durationMs: clip.durationMs, createdAt: clip.createdAt, extension, sizeBytes, crc32 });
    }
    assertNotAborted(signal);
    const manifest: TransferManifest = boardSnapshot
      ? { format: 'soundboard-transfer', version: 2, clips: entries, boards: boardSnapshot }
      : { format: 'soundboard-transfer', version: 1, clips: entries };
    const json = JSON.stringify(manifest);
    if (new TextEncoder().encode(json).length > MAX_TRANSFER_MANIFEST_BYTES) throw new Error('The transfer manifest is larger than 1 MiB.');
    (folder as unknown as TransferDirectory).createFile(TRANSFER_MANIFEST_NAME, 'application/json').write(json);
    return { count: entries.length, folderUri: folder.uri };
  } catch (error) {
    if (folder.exists) folder.delete();
    throw error;
  }
}

/** Pick and validate exactly one folder selected by the user. */
export async function pickTransferFolder(signal?: AbortSignal, listFiles?: ListTransferFiles): Promise<TransferSource | null> {
  assertNotAborted(signal);
  let directory: Directory;
  const picked = await pickDirectory();
  if (!picked) return null;
  directory = picked;
  assertNotAborted(signal);
  const root = directory as unknown as TransferDirectory;
  const resolvedFiles = directory.uri.startsWith('content://') && listFiles
    ? await listFiles(directory.uri)
    : undefined;
  assertNotAborted(signal);
  const fileIndex = indexTransferFiles(root, resolvedFiles);
  const manifestFile = fileIn(fileIndex, TRANSFER_MANIFEST_NAME);
  if (!manifestFile?.exists) throw new Error('This folder does not contain a complete Soundboard transfer.');
  if (manifestFile.size <= 0 || manifestFile.size > MAX_TRANSFER_MANIFEST_BYTES) throw new Error('The transfer manifest is empty or larger than 1 MiB.');
  let raw: unknown;
  try { raw = JSON.parse(await manifestFile.text()); }
  catch (error) { throw new Error('The transfer manifest is unreadable or incomplete.', { cause: error }); }
  const manifest = validateManifest(raw);
  assertUniqueFileNames(fileIndex);
  for (const entry of manifest.clips) {
    assertNotAborted(signal);
    const name = `${entry.id}.${entry.extension}`;
    const file = fileIn(fileIndex, name);
    if (!file?.exists || file.size !== entry.sizeBytes) throw new Error(`Transfer audio file ${name} is missing or incomplete.`);
  }
  return { directory, manifest, fileIndex };
}

/** Copy one picked entry into a new app-private destination file and verify it. */
export async function copyTransferEntry(
  source: TransferSource,
  entry: TransferManifestEntry,
  destination: File,
  signal?: AbortSignal,
  stageTransferAudio?: StageTransferAudio,
): Promise<void> {
  assertNotAborted(signal);
  if (!source?.directory || !source.manifest?.clips.some((item) => item.id === entry.id && item.extension === entry.extension && item.crc32 === entry.crc32 && item.sizeBytes === entry.sizeBytes)) throw new Error('The selected clip does not belong to this transfer folder.');
  const fileIndex = source.fileIndex ?? indexTransferFiles(source.directory as unknown as TransferDirectory);
  const input = fileIn(fileIndex, `${entry.id}.${entry.extension}`);
  if (!input) throw new Error(`Transfer audio file ${entry.id}.${entry.extension} is missing.`);
  let stagedFile: File | null = null;
  try {
    let copySource = input;
    if (input.uri.startsWith('content://') && stageTransferAudio) {
      const stagedUri = await stageTransferAudio(input.uri, entry.sizeBytes);
      if (typeof stagedUri !== 'string' || !stagedUri.startsWith('file://')) {
        throw new Error('The transfer audio could not be staged in app storage.');
      }
      stagedFile = new File(stagedUri);
      assertNotAborted(signal);
      copySource = stagedFile as unknown as TransferFile;
    }
    await copyAndVerify(copySource, destination as unknown as TransferFile, entry.sizeBytes, entry.crc32, signal);
  } finally {
    if (stagedFile?.exists) {
      try { stagedFile.delete(); }
      catch { /* Keep the copy result or its original validation error authoritative. */ }
    }
  }
}
