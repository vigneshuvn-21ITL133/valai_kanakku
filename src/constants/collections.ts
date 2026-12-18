import type { CollectionKey, DataSnapshot } from '@/types';

/** Logical collection -> JSON file name (without extension). */
export const COLLECTION_FILES: Record<CollectionKey, string> = {
  users: 'users',
  farms: 'farms',
  varieties: 'banana-varieties',
  brokers: 'brokers',
  incharges: 'incharges',
  harvests: 'harvest-sessions',
  slots: 'slots',
  thaars: 'thaar-entries',
  deductionRules: 'deduction-rules',
  dailyRates: 'daily-rates',
  commissions: 'commissions',
  expenses: 'expenses',
  settlements: 'settlements',
  confirmations: 'confirmations',
  invoices: 'invoices',
  payments: 'payments',
  activityLogs: 'activity-logs',
  uploadedSheets: 'uploaded-sheets',
};

export const SETTINGS_FILE = 'settings';

/** Collections added after version 1 backups were made: missing in an older backup means empty. */
export const OPTIONAL_COLLECTIONS: CollectionKey[] = ['uploadedSheets'];

export const COLLECTION_KEYS = Object.keys(COLLECTION_FILES) as CollectionKey[];

/** A fresh, completely empty data set. The app never ships sample records. */
export function emptyData(): DataSnapshot {
  return {
    users: [],
    farms: [],
    varieties: [],
    brokers: [],
    incharges: [],
    harvests: [],
    slots: [],
    thaars: [],
    deductionRules: [],
    dailyRates: [],
    commissions: [],
    expenses: [],
    settlements: [],
    confirmations: [],
    invoices: [],
    payments: [],
    activityLogs: [],
    uploadedSheets: [],
  };
}
