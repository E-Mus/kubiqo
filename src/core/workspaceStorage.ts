import { normalizeProjectWorkspace, openProjectWorkspace, type ProjectWorkspace } from './projects';
import { Emitter, uid } from './store';

const DB_NAME = 'kubiqo.projects';
const STORE_NAME = 'workspace';
const KEY = 'current';
const RECOVERY_KEY = 'roomplanner.workspace-recovery.v1';
const BACKUP_INTERVAL = 14 * 24 * 60 * 60 * 1000;

export interface WorkspaceRecord {
  workspace: ProjectWorkspace;
  writer: string;
  sequence: number;
  previous: string | null;
  createdAt: number;
  changedAt: number;
  backupAt: number;
  persistenceRequested?: boolean;
}

interface WorkspaceDatabase {
  read(): Promise<WorkspaceRecord | undefined>;
  write(record: WorkspaceRecord, expected: string | null): Promise<boolean>;
}

interface StorageOptions {
  database(): Promise<WorkspaceDatabase | undefined>;
  recovery?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  storageManager?: Pick<StorageManager, 'persist' | 'persisted'>;
}

export interface WorkspaceStorageStatus {
  backend: 'indexedDB' | 'localStorage' | 'memory';
  permanent: boolean;
  backupSuggested: boolean;
  problem?: 'conflict' | 'write';
  backupAt?: number;
}

const revision = (record: WorkspaceRecord | undefined) => record ? `${record.writer}/${record.sequence}` : null;

function openDatabase(factory: IDBFactory): Promise<WorkspaceDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, 1);
    let abandoned = false;
    const timeout = setTimeout(() => abandon(), 1500);
    function abandon(error?: unknown) {
      abandoned = true;
      clearTimeout(timeout);
      reject(error ?? new Error('Der Projektspeicher ist blockiert.'));
    }
    request.onerror = () => abandon(request.error);
    request.onblocked = () => abandon();
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => {
      clearTimeout(timeout);
      const db = request.result;
      if (abandoned) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve({
        read: () => new Promise((done, fail) => {
          const transaction = db.transaction(STORE_NAME, 'readonly');
          const entry = transaction.objectStore(STORE_NAME).get(KEY);
          transaction.oncomplete = () => done(entry.result as WorkspaceRecord | undefined);
          transaction.onabort = () => fail(transaction.error);
        }),
        write: (record, expected) => new Promise((done, fail) => {
          const transaction = db.transaction(STORE_NAME, 'readwrite');
          const store = transaction.objectStore(STORE_NAME);
          const entry = store.get(KEY);
          let matches = false;
          transaction.oncomplete = () => done(matches);
          transaction.onabort = () => fail(transaction.error);
          entry.onsuccess = () => {
            matches = revision(entry.result as WorkspaceRecord | undefined) === expected;
            if (matches) store.put(record, KEY);
          };
        }),
      });
    };
  });
}

function defaultOptions(): StorageOptions {
  let recovery: Storage | undefined;
  try { recovery = globalThis.localStorage; } catch { /* deaktiviert */ }
  return {
    database: async () => globalThis.indexedDB ? openDatabase(globalThis.indexedDB) : undefined,
    recovery,
    storageManager: globalThis.navigator?.storage,
  };
}

function readRecovery(storage: StorageOptions['recovery']): WorkspaceRecord | undefined {
  try {
    const raw = storage?.getItem(RECOVERY_KEY);
    if (!raw) return;
    const entry = JSON.parse(raw) as WorkspaceRecord;
    if (typeof entry.writer !== 'string' || !Number.isInteger(entry.sequence) ||
      typeof entry.createdAt !== 'number' || typeof entry.changedAt !== 'number' || typeof entry.backupAt !== 'number') return;
    const workspace = normalizeProjectWorkspace(entry.workspace);
    if (workspace) return { ...entry, workspace };
  } catch { /* Der letzte lesbare Stand bleibt maßgeblich. */ }
}

function canRecover(entry: WorkspaceRecord, durable: WorkspaceRecord | undefined) {
  if (!durable) return true;
  return entry.previous === revision(durable) || (entry.writer === durable.writer && entry.sequence > durable.sequence);
}

export class WorkspaceStorage extends Emitter<{ status: WorkspaceStorageStatus }> {
  private readonly writer = uid('session');
  private sequence = 0;
  private tail: Promise<unknown> = Promise.resolve();
  private pending?: WorkspaceRecord;
  private inProgress = false;
  private requestedPersistence = false;
  private permanent = false;
  private backend: WorkspaceStorageStatus['backend'];
  private problem?: WorkspaceStorageStatus['problem'];
  private primaryRevision: string | null;
  private createdAt: number;
  private changedAt: number;
  private backupAt: number;

  constructor(
    private readonly options: StorageOptions,
    private db: WorkspaceDatabase | undefined,
    private current: WorkspaceRecord | undefined,
  ) {
    super();
    this.primaryRevision = db ? revision(current) : current?.previous ?? null;
    this.backend = db ? 'indexedDB' : options.recovery ? 'localStorage' : 'memory';
    this.createdAt = current?.createdAt ?? Date.now();
    this.changedAt = current?.changedAt ?? 0;
    this.backupAt = current?.backupAt ?? 0;
    this.requestedPersistence = current?.persistenceRequested === true;
    void this.checkPersistence();
  }

  status(now = Date.now()): WorkspaceStorageStatus {
    return {
      backend: this.backend, permanent: this.backend === 'indexedDB' && this.permanent, problem: this.problem,
      backupAt: this.backupAt || undefined,
      backupSuggested: this.changedAt > this.backupAt && now - (this.backupAt || this.createdAt) >= BACKUP_INTERVAL,
    };
  }

  private async checkPersistence(request = false) {
    const manager = this.options.storageManager;
    if (!manager || !this.db) return;
    try {
      this.permanent = await manager.persisted() || (request && await manager.persist());
      this.emit('status', this.status());
    } catch { /* In diesem Browser hat die Abfrage keine Auswirkung auf das Speichern. */ }
  }

  save(workspace: ProjectWorkspace, purpose: 'checkpoint' | 'change' | 'backup' = 'checkpoint', recoverOnClose = true) {
    const now = Math.max(Date.now(), Math.max(this.changedAt, this.backupAt) + 1);
    if (purpose === 'change') this.changedAt = now;
    else if (purpose === 'backup') this.backupAt = now;
    const record = {
      workspace: structuredClone(workspace), writer: this.writer, sequence: ++this.sequence, previous: this.primaryRevision,
      createdAt: this.createdAt, changedAt: this.changedAt, backupAt: this.backupAt,
      persistenceRequested: this.requestedPersistence,
    };
    if (recoverOnClose) this.pending = record;
    this.emit('status', this.status());
    const saved = this.inProgress ? this.tail.then(() => this.commit(record)) : this.commit(record);
    this.inProgress = true;
    const tail = saved.finally(() => { if (this.tail === tail) this.inProgress = false; });
    this.tail = tail;
    return saved;
  }

  /** Sichert einen noch laufenden Schreibauftrag bei Navigation oder Tab-Wechsel. */
  preservePending() {
    if (this.pending && this.problem !== 'conflict') this.writeRecovery(this.pending);
  }

  private writeRecovery(record: WorkspaceRecord) {
    try {
      const storage = this.options.recovery;
      if (!storage) return false;
      // Abbruchbestände eines anderen Tabs nur ersetzen, wenn dessen Stand übernommen wurde.
      const previous = readRecovery(storage);
      if (previous && previous.writer !== this.writer && revision(previous) !== revision(this.current)) return false;
      storage.setItem(RECOVERY_KEY, JSON.stringify(record));
      return true;
    } catch {
      return false;
    }
  }

  private clearRecovery(saved: WorkspaceRecord) {
    try {
      const storage = this.options.recovery;
      const journal = readRecovery(storage);
      if (journal && (revision(journal) === revision(this.current) ||
        (journal.writer === saved.writer && journal.sequence <= saved.sequence))) storage?.removeItem(RECOVERY_KEY);
    } catch { /* IndexedDB enthält den bestätigten Stand. */ }
  }

  private async commit(record: WorkspaceRecord): Promise<boolean> {
    if (this.problem === 'conflict') return false;
    if (this.db) {
      const requestPersistence = !this.requestedPersistence && record.changedAt > 0;
      const persistedRecord = { ...record, persistenceRequested: this.requestedPersistence || requestPersistence };
      try {
        if (!await this.db.write(persistedRecord, this.primaryRevision)) {
          this.problem = 'conflict';
          this.emit('status', this.status());
          return false;
        }
        this.clearRecovery(record);
        this.primaryRevision = revision(record);
        this.backend = 'indexedDB';
        this.problem = undefined;
        this.current = persistedRecord;
        this.requestedPersistence = persistedRecord.persistenceRequested;
        if (this.pending === record) this.pending = undefined;
        if (requestPersistence) void this.checkPersistence(true);
        this.emit('status', this.status());
        return true;
      } catch {
        this.db = undefined;
      }
    }
    const success = this.writeRecovery(record);
    this.backend = success ? 'localStorage' : 'memory';
    this.problem = success ? undefined : 'write';
    if (success) {
      this.current = record;
      if (this.pending === record) this.pending = undefined;
    }
    this.emit('status', this.status());
    return success;
  }
}

export async function openWorkspaceStorage(options = defaultOptions()): Promise<{
  workspace: ProjectWorkspace;
  welcome: boolean;
  store: WorkspaceStorage;
}> {
  const journal = readRecovery(options.recovery);
  let db: WorkspaceDatabase | undefined;
  let durable: WorkspaceRecord | undefined;
  try {
    db = await options.database();
    durable = await db?.read();
    if (db && journal && revision(durable) !== revision(journal) && canRecover(journal, durable)) {
      durable = await db.write(journal, revision(durable)) ? journal : await db.read();
    }
    if (durable) {
      const workspace = normalizeProjectWorkspace(durable.workspace);
      if (!workspace) throw new Error('Ungültiger Projektspeicher.');
      return { workspace, welcome: false, store: new WorkspaceStorage(options, db, durable) };
    }
  } catch {
    db = undefined;
  }
  if (journal) {
    return { workspace: journal.workspace, welcome: false, store: new WorkspaceStorage(options, undefined, journal) };
  }
  const opened = openProjectWorkspace();
  const store = new WorkspaceStorage(options, db, undefined);
  if (!await store.save(opened.workspace) && store.status().problem === 'conflict') {
    // Ein zweiter Tab hat in der Zwischenzeit den Bestand initialisiert.
    const latest = await db?.read();
    const workspace = normalizeProjectWorkspace(latest?.workspace);
    if (latest && workspace) return { workspace, welcome: false, store: new WorkspaceStorage(options, db, latest) };
  }
  return { ...opened, store };
}
