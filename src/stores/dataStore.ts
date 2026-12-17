import { create } from 'zustand';
import { COLLECTION_FILES, COLLECTION_KEYS, emptyData } from '@/constants/collections';
import { jsonStore } from '@/services/storage/expoAdapter';
import { StorageError } from '@/services/storage/jsonStore';
import type { CollectionKey, DataSnapshot, Entities } from '@/types';

export interface LoadIssue {
  collection: string;
  code: string;
}

interface DataState {
  ready: boolean;
  issues: LoadIssue[];
  data: DataSnapshot;
  /** Read every JSON file into memory. Starts empty on first launch. */
  load(): Promise<void>;
  /**
   * Replace whole collections in memory and persist them. If saving fails the
   * in-memory state is rolled back so memory and disk never disagree.
   */
  commit(patch: Partial<DataSnapshot>): Promise<void>;
  /** Move an unreadable file aside, then reload. */
  resolveIssue(collection: string): Promise<void>;
}

export const upserted = <T extends { id: string }>(list: T[], item: T): T[] =>
  list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [...list, item];

export const removed = <T extends { id: string }>(list: T[], id: string): T[] =>
  list.filter((x) => x.id !== id);

export const useDataStore = create<DataState>()((set, get) => ({
  ready: false,
  issues: [],
  data: emptyData(),

  async load() {
    await jsonStore.init();
    const next = emptyData() as Record<CollectionKey, unknown[]>;
    const issues: LoadIssue[] = [];
    await Promise.all(
      COLLECTION_KEYS.map(async (key) => {
        try {
          const { items } = await jsonStore.readCollection<unknown>(COLLECTION_FILES[key]);
          next[key] = items;
        } catch (e) {
          issues.push({
            collection: COLLECTION_FILES[key],
            code: e instanceof StorageError ? e.code : 'UNKNOWN',
          });
        }
      }),
    );
    if (issues.length > 0) {
      set({ issues, ready: false });
      return;
    }
    set({ data: next as unknown as DataSnapshot, issues: [], ready: true });
  },

  async commit(patch) {
    const keys = Object.keys(patch) as CollectionKey[];
    const previous = get().data;
    set((s) => ({ data: { ...s.data, ...patch } }));
    const next = get().data;
    const written: CollectionKey[] = [];
    try {
      for (const key of keys) {
        await jsonStore.writeCollection(COLLECTION_FILES[key], next[key] as unknown[]);
        written.push(key);
      }
    } catch (e) {
      set((s) => {
        const data = { ...s.data } as Record<CollectionKey, unknown[]>;
        for (const key of keys) data[key] = previous[key];
        return { data: data as unknown as DataSnapshot };
      });
      for (const key of written) {
        try {
          await jsonStore.writeCollection(COLLECTION_FILES[key], previous[key] as unknown[]);
        } catch {
          // best effort: the next successful save rewrites the file anyway
        }
      }
      throw e;
    }
  },

  async resolveIssue(collection) {
    await jsonStore.quarantine(collection);
    await get().load();
  },
}));

export type Collection<K extends CollectionKey> = Entities[K][];
