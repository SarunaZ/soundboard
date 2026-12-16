/** Local recording-rights acknowledgment, distinct from any future published-terms acceptance. */
export const RECORDING_RIGHTS_VERSION = 'recording-rights-ack-1';
const LEGACY_RECORDING_RIGHTS_VERSION = 'qa-draft-2026-11-04';

export interface RecordingRightsStorage {
  readAcknowledgment(): Promise<unknown | null>;
  writeAcknowledgment(value: { version: string; acknowledged: true }): Promise<void>;
}

export interface RecordingRightsFileSystem {
  Directory: new (parent: any, name: string) => { exists: boolean; create(options: { intermediates: boolean; idempotent: boolean }): void };
  File: new (parent: any, name: string) => {
    readonly exists: boolean;
    textSync(): string;
    create(options: { overwrite: boolean }): void;
    write(contents: string): void;
    moveSync(target: unknown, options: { overwrite: boolean }): void;
  };
  Paths: { document: unknown };
}

export function hasRecordingRightsAcknowledgment(value: unknown, version = RECORDING_RIGHTS_VERSION): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  // Only this reminder may reuse the old marker. A future terms revision must prompt again.
  const versionMatches = record.version === version || (version === 'recording-rights-ack-1' && record.version === LEGACY_RECORDING_RIGHTS_VERSION);
  return Object.keys(record).length === 2 && versionMatches && record.acknowledged === true;
}

/** Kept outside backup data and written atomically. Read/write errors propagate so callers fail closed. */
export function createRecordingRightsStorage(fileSystem: RecordingRightsFileSystem): RecordingRightsStorage {
  const { Directory, File, Paths } = fileSystem;
  const directory = new Directory(Paths.document, 'recording-rights');
  const marker = new File(directory, 'acknowledgment.json');
  return {
    async readAcknowledgment() {
      if (!marker.exists) return null;
      try { return JSON.parse(marker.textSync()) as unknown; } catch { return null; }
    },
    async writeAcknowledgment(value) {
      if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
      const staged = new File(directory, 'acknowledgment.json.next');
      staged.create({ overwrite: true });
      staged.write(JSON.stringify(value));
      staged.moveSync(marker, { overwrite: true });
    },
  };
}

export async function createDeviceRecordingRightsStorage(): Promise<RecordingRightsStorage> {
  const fileSystem = await import('expo-file-system');
  return createRecordingRightsStorage(fileSystem);
}

/** A request becomes authorized only after exact-version local acceptance has been durably written. */
export class RecordingRightsCoordinator {
  private readonly storage: RecordingRightsStorage;
  private readonly version: string;
  constructor(storage: RecordingRightsStorage, version = RECORDING_RIGHTS_VERSION) {
    this.storage = storage;
    this.version = version;
  }
  async isAcknowledged(): Promise<boolean> {
    return hasRecordingRightsAcknowledgment(await this.storage.readAcknowledgment(), this.version);
  }
  async accept(): Promise<void> {
    await this.storage.writeAcknowledgment({ version: this.version, acknowledged: true });
  }
}

export type RecordingAction = 'record' | 'device-audio';
export type RecordingCommandDecision = { type: 'start'; action: RecordingAction } | { type: 'acknowledge' } | { type: 'declined' };

/** One boundary shared by shortcut, chooser, and initial-action recording commands. */
export class RecordingCommandGate {
  private readonly rights: RecordingRightsCoordinator;
  private pending: RecordingAction | null = null;
  private revision = 0;
  constructor(rights: RecordingRightsCoordinator) { this.rights = rights; }
  async request(action: RecordingAction): Promise<RecordingCommandDecision> {
    const revision = this.revision;
    if (this.pending) return { type: 'acknowledge' };
    if (await this.rights.isAcknowledged()) return revision === this.revision ? { type: 'start', action } : { type: 'declined' };
    if (revision !== this.revision) return { type: 'declined' };
    this.pending = action;
    return { type: 'acknowledge' };
  }
  decline(): RecordingCommandDecision {
    this.revision += 1;
    this.pending = null;
    return { type: 'declined' };
  }
  async accept(): Promise<RecordingAction | null> {
    if (!this.pending) return null;
    const action = this.pending;
    const revision = this.revision;
    await this.rights.accept();
    if (revision !== this.revision || action !== this.pending) return null;
    this.pending = null;
    return action;
  }
}
