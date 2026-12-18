import { COLLECTION_KEYS, OPTIONAL_COLLECTIONS } from '@/constants/collections';
import type { CollectionKey, DataSnapshot, Settings } from '@/types';

export const BACKUP_FORMAT = 'vazhaikanakku-backup';
export const BACKUP_FORMAT_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  appVersion: string;
  exportedAt: string;
  collections: DataSnapshot;
  settings?: Settings;
}

export function buildBackup(
  data: DataSnapshot,
  settings: Settings | undefined,
  appVersion: string,
  now: Date = new Date(),
): BackupFile {
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion,
    exportedAt: now.toISOString(),
    collections: data,
    settings,
  };
}

export type BackupCheck =
  | { ok: true; backup: BackupFile; counts: Record<CollectionKey, number> }
  | { ok: false; error: string; detail?: string };

const isObject = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

/** Validate an untrusted backup file BEFORE anything on the device is touched. */
export function validateBackup(raw: unknown): BackupCheck {
  if (!isObject(raw) || raw.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'err.backupNotVazhai' };
  }
  if (typeof raw.formatVersion !== 'number' || raw.formatVersion > BACKUP_FORMAT_VERSION) {
    return { ok: false, error: 'err.backupNewer' };
  }
  const collections = raw.collections;
  if (!isObject(collections)) return { ok: false, error: 'err.backupInvalid' };

  const counts = {} as Record<CollectionKey, number>;
  const ids: Partial<Record<CollectionKey, Set<string>>> = {};

  for (const key of COLLECTION_KEYS) {
    if (collections[key] === undefined && OPTIONAL_COLLECTIONS.includes(key)) {
      collections[key] = [];
    }
    const list = collections[key];
    if (!Array.isArray(list)) {
      return { ok: false, error: 'err.backupInvalid', detail: key };
    }
    const seen = new Set<string>();
    for (const item of list) {
      if (!isObject(item) || typeof item.id !== 'string' || item.id === '') {
        return { ok: false, error: 'err.backupInvalid', detail: key };
      }
      if (seen.has(item.id)) {
        return { ok: false, error: 'err.backupDuplicate', detail: `${key}:${item.id}` };
      }
      seen.add(item.id);
    }
    ids[key] = seen;
    counts[key] = list.length;
  }

  // Referential sanity: catches truncated or hand-edited files.
  const refs: [CollectionKey, string, CollectionKey][] = [
    ['slots', 'harvestId', 'harvests'],
    ['thaars', 'slotId', 'slots'],
    ['thaars', 'harvestId', 'harvests'],
    ['expenses', 'harvestId', 'harvests'],
    ['settlements', 'harvestId', 'harvests'],
    ['confirmations', 'settlementId', 'settlements'],
    ['invoices', 'settlementId', 'settlements'],
    ['payments', 'settlementId', 'settlements'],
    ['commissions', 'harvestId', 'harvests'],
  ];
  for (const [from, field, to] of refs) {
    for (const item of collections[from] as Record<string, unknown>[]) {
      const target = item[field];
      if (typeof target !== 'string' || !ids[to]?.has(target)) {
        return { ok: false, error: 'err.backupBroken', detail: `${from}.${field}` };
      }
    }
  }

  return {
    ok: true,
    backup: raw as unknown as BackupFile,
    counts,
  };
}
