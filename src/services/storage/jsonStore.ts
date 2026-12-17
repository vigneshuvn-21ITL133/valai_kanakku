/**
 * Local JSON storage with crash-safe writes.
 *
 * Every collection lives in `<name>.json` wrapped in a versioned envelope.
 * A save goes: previous file -> `.bak`, new content -> `.tmp`, `.tmp` -> main.
 * On read the newest VALID copy of (`.tmp`, main, `.bak`) wins, so an
 * interrupted write can never lose the last good data.
 */

export const STORAGE_VERSION = 1;

export interface FileAdapter {
  init?(): Promise<void>;
  read(name: string): Promise<string | null>;
  write(name: string, text: string): Promise<void>;
  remove(name: string): Promise<void>;
  /** Move `from` onto `to`, replacing `to` when it exists. */
  rename(from: string, to: string): Promise<void>;
}

export interface Envelope<T = unknown> {
  storageVersion: number;
  collection: string;
  updatedAt: string;
  items: T[];
}

export type Migration = (env: Envelope) => Envelope;

export type StorageErrorCode = 'CORRUPT' | 'NEWER_VERSION' | 'INVALID_WRITE';

export class StorageError extends Error {
  constructor(
    public readonly code: StorageErrorCode,
    public readonly collection: string,
    message: string,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

export function parseEnvelope(text: string | null): Envelope | null {
  if (text === null) return null;
  try {
    const v: unknown = JSON.parse(text);
    if (
      v !== null &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      typeof (v as Envelope).storageVersion === 'number' &&
      typeof (v as Envelope).updatedAt === 'string' &&
      Array.isArray((v as Envelope).items)
    ) {
      return v as Envelope;
    }
  } catch {
    // fall through: not valid JSON
  }
  return null;
}

export interface JsonStoreOptions {
  /** `migrations[n]` upgrades an envelope from version n to n + 1. */
  migrations?: Record<number, Migration>;
  currentVersion?: number;
  now?: () => Date;
}

export interface ReadResult<T> {
  items: T[];
  /** True when the file had to be rebuilt from a `.tmp` / `.bak` copy or migrated. */
  recovered: boolean;
}

export function createJsonStore(adapter: FileAdapter, options: JsonStoreOptions = {}) {
  const currentVersion = options.currentVersion ?? STORAGE_VERSION;
  const migrations = options.migrations ?? {};
  const now = options.now ?? (() => new Date());
  const queues = new Map<string, Promise<unknown>>();
  const lastStamp = new Map<string, number>();

  const mainName = (c: string) => `${c}.json`;
  const tmpName = (c: string) => `${c}.json.tmp`;
  const bakName = (c: string) => `${c}.json.bak`;

  /** Serialise all operations on one collection so writes never interleave. */
  function enqueue<T>(collection: string, job: () => Promise<T>): Promise<T> {
    const previous = queues.get(collection) ?? Promise.resolve();
    const next = previous.then(job, job);
    queues.set(
      collection,
      next.catch(() => undefined),
    );
    return next;
  }

  function stamp(collection: string): string {
    const t = Math.max(now().getTime(), (lastStamp.get(collection) ?? 0) + 1);
    lastStamp.set(collection, t);
    return new Date(t).toISOString();
  }

  function migrate(collection: string, env: Envelope): { env: Envelope; migrated: boolean } {
    if (env.storageVersion > currentVersion) {
      throw new StorageError(
        'NEWER_VERSION',
        collection,
        `${collection} was written by a newer app version (${env.storageVersion})`,
      );
    }
    let migrated = false;
    let result = env;
    while (result.storageVersion < currentVersion) {
      const step = migrations[result.storageVersion];
      if (!step) {
        throw new StorageError(
          'CORRUPT',
          collection,
          `no migration from version ${result.storageVersion}`,
        );
      }
      result = { ...step(result), storageVersion: result.storageVersion + 1 };
      migrated = true;
    }
    return { env: result, migrated };
  }

  async function writeUnqueued(collection: string, items: unknown[]): Promise<void> {
    const envelope: Envelope = {
      storageVersion: currentVersion,
      collection,
      updatedAt: stamp(collection),
      items,
    };
    const text = JSON.stringify(envelope);
    // Validate before touching disk: never persist something we cannot read back.
    if (parseEnvelope(text) === null) {
      throw new StorageError('INVALID_WRITE', collection, 'refused to write invalid JSON');
    }
    const previous = await adapter.read(mainName(collection));
    if (previous !== null && parseEnvelope(previous) !== null) {
      await adapter.write(bakName(collection), previous);
    }
    await adapter.write(tmpName(collection), text);
    await adapter.rename(tmpName(collection), mainName(collection));
  }

  async function readUnqueued<T>(collection: string): Promise<ReadResult<T>> {
    const sources = [
      { kind: 'tmp', text: await adapter.read(tmpName(collection)) },
      { kind: 'main', text: await adapter.read(mainName(collection)) },
      { kind: 'bak', text: await adapter.read(bakName(collection)) },
    ] as const;

    const valid = sources
      .map((s) => ({ ...s, env: parseEnvelope(s.text) }))
      .filter((s): s is typeof s & { env: Envelope } => s.env !== null);

    if (valid.length === 0) {
      const anyData = sources.some((s) => s.text !== null && s.text.trim() !== '');
      if (anyData) {
        throw new StorageError('CORRUPT', collection, `${collection} cannot be read`);
      }
      return { items: [], recovered: false };
    }

    // Newest wins; on equal timestamps prefer tmp > main > bak (list order).
    const best = valid.reduce((a, b) => (b.env.updatedAt > a.env.updatedAt ? b : a));
    const { env, migrated } = migrate(collection, best.env);
    const recovered = best.kind !== 'main' || migrated;
    if (recovered) {
      // Heal: make the main file hold the chosen content again.
      await writeUnqueued(collection, env.items);
      await adapter.remove(tmpName(collection));
    } else if (sources[0].text !== null) {
      await adapter.remove(tmpName(collection));
    }
    return { items: env.items as T[], recovered };
  }

  return {
    async init(): Promise<void> {
      await adapter.init?.();
    },
    readCollection<T>(collection: string): Promise<ReadResult<T>> {
      return enqueue(collection, () => readUnqueued<T>(collection));
    },
    writeCollection<T>(collection: string, items: T[]): Promise<void> {
      return enqueue(collection, () => writeUnqueued(collection, items));
    },
    /** Move an unreadable file aside so the app can start with an empty collection. */
    quarantine(collection: string): Promise<void> {
      return enqueue(collection, async () => {
        const text = await adapter.read(mainName(collection));
        if (text !== null) await adapter.write(`${collection}.json.corrupt`, text);
        await adapter.remove(mainName(collection));
        await adapter.remove(tmpName(collection));
        await adapter.remove(bakName(collection));
      });
    },
  };
}

export type JsonStore = ReturnType<typeof createJsonStore>;
