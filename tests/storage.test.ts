import { describe, expect, test } from 'bun:test';
import {
  createJsonStore,
  StorageError,
  type FileAdapter,
} from '@/services/storage/jsonStore';

/** In-memory stand-in for the device file system. */
function memoryAdapter(initial: Record<string, string> = {}) {
  const files = new Map<string, string>(Object.entries(initial));
  const adapter: FileAdapter = {
    async read(name) {
      return files.get(name) ?? null;
    },
    async write(name, text) {
      files.set(name, text);
    },
    async remove(name) {
      files.delete(name);
    },
    async rename(from, to) {
      const text = files.get(from);
      if (text === undefined) throw new Error('missing source');
      files.set(to, text);
      files.delete(from);
    },
  };
  return { adapter, files };
}

describe('json store', () => {
  test('a missing collection starts empty (no fake data)', async () => {
    const { adapter } = memoryAdapter();
    const store = createJsonStore(adapter);
    expect(await store.readCollection('farms')).toEqual({ items: [], recovered: false });
  });

  test('write then read round-trips', async () => {
    const { adapter, files } = memoryAdapter();
    const store = createJsonStore(adapter);
    await store.writeCollection('farms', [{ id: 'a', name: 'Farm' }]);
    expect(files.has('farms.json')).toBe(true);
    expect(files.has('farms.json.tmp')).toBe(false);
    const read = await store.readCollection<{ id: string; name: string }>('farms');
    expect(read.items).toEqual([{ id: 'a', name: 'Farm' }]);
  });

  test('keeps a .bak of the previous version', async () => {
    const { adapter, files } = memoryAdapter();
    const store = createJsonStore(adapter);
    await store.writeCollection('farms', [{ id: 'old' }]);
    await store.writeCollection('farms', [{ id: 'new' }]);
    expect(JSON.parse(files.get('farms.json.bak')!).items).toEqual([{ id: 'old' }]);
  });

  test('recovers when the app died halfway through writing the temp file', async () => {
    const { adapter, files } = memoryAdapter();
    const store = createJsonStore(adapter);
    await store.writeCollection('farms', [{ id: 'good' }]);
    files.set('farms.json.tmp', '{"storageVersion":1,"collection":"farms","upda'); // truncated
    const read = await store.readCollection<{ id: string }>('farms');
    expect(read.items).toEqual([{ id: 'good' }]);
    expect(files.has('farms.json.tmp')).toBe(false);
  });

  test('recovers when the app died after the temp file was complete', async () => {
    const { adapter, files } = memoryAdapter();
    const store = createJsonStore(adapter);
    await store.writeCollection('farms', [{ id: 'v1' }]);
    // simulate: new content fully written to .tmp, main still old
    const newer = JSON.parse(files.get('farms.json')!);
    newer.items = [{ id: 'v2' }];
    newer.updatedAt = new Date(Date.now() + 5000).toISOString();
    files.set('farms.json.tmp', JSON.stringify(newer));
    const read = await store.readCollection<{ id: string }>('farms');
    expect(read.items).toEqual([{ id: 'v2' }]);
    expect(read.recovered).toBe(true);
    expect(JSON.parse(files.get('farms.json')!).items).toEqual([{ id: 'v2' }]);
  });

  test('falls back to the backup when the main file is corrupt', async () => {
    const { adapter, files } = memoryAdapter();
    const store = createJsonStore(adapter);
    await store.writeCollection('farms', [{ id: 'one' }]);
    await store.writeCollection('farms', [{ id: 'two' }]);
    files.set('farms.json', 'not json at all');
    const read = await store.readCollection<{ id: string }>('farms');
    expect(read.items).toEqual([{ id: 'one' }]);
    expect(read.recovered).toBe(true);
  });

  test('refuses to silently discard unreadable data', async () => {
    const { adapter } = memoryAdapter({ 'farms.json': '{{{{' });
    const store = createJsonStore(adapter);
    await expect(store.readCollection('farms')).rejects.toBeInstanceOf(StorageError);
  });

  test('quarantine moves a corrupt file aside so the app can continue', async () => {
    const { adapter, files } = memoryAdapter({ 'farms.json': '{{{{' });
    const store = createJsonStore(adapter);
    await store.quarantine('farms');
    expect(files.get('farms.json.corrupt')).toBe('{{{{');
    expect((await store.readCollection('farms')).items).toEqual([]);
  });

  test('rejects data written by a newer app version', async () => {
    const { adapter } = memoryAdapter({
      'farms.json': JSON.stringify({
        storageVersion: 99,
        collection: 'farms',
        updatedAt: new Date().toISOString(),
        items: [],
      }),
    });
    const store = createJsonStore(adapter);
    await expect(store.readCollection('farms')).rejects.toMatchObject({ code: 'NEWER_VERSION' });
  });

  test('runs migrations for older versions', async () => {
    const { adapter } = memoryAdapter({
      'farms.json': JSON.stringify({
        storageVersion: 1,
        collection: 'farms',
        updatedAt: new Date().toISOString(),
        items: [{ id: 'a', title: 'old name' }],
      }),
    });
    const store = createJsonStore(adapter, {
      currentVersion: 2,
      migrations: {
        1: (env) => ({
          ...env,
          items: (env.items as { id: string; title: string }[]).map((i) => ({ id: i.id, name: i.title })),
        }),
      },
    });
    const read = await store.readCollection<{ id: string; name: string }>('farms');
    expect(read.items).toEqual([{ id: 'a', name: 'old name' }]);
    expect(read.recovered).toBe(true);
  });

  test('concurrent writes are applied in order', async () => {
    const { adapter } = memoryAdapter();
    const store = createJsonStore(adapter);
    await Promise.all([
      store.writeCollection('farms', [{ id: '1' }]),
      store.writeCollection('farms', [{ id: '1' }, { id: '2' }]),
      store.writeCollection('farms', [{ id: '1' }, { id: '2' }, { id: '3' }]),
    ]);
    expect((await store.readCollection('farms')).items).toHaveLength(3);
  });
});
