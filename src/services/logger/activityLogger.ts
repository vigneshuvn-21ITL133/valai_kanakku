import { upserted, useDataStore } from '@/stores/dataStore';
import { useSessionStore } from '@/stores/sessionStore';
import type { ActivityLog } from '@/types';
import { newId, nowISO } from '@/utils/id';

export type LogModule =
  | 'USER'
  | 'FARM'
  | 'VARIETY'
  | 'BROKER'
  | 'INCHARGE'
  | 'DEDUCTION'
  | 'RATE'
  | 'HARVEST'
  | 'WEIGHING'
  | 'COMMISSION'
  | 'EXPENSE'
  | 'SETTLEMENT'
  | 'CONFIRMATION'
  | 'INVOICE'
  | 'PAYMENT'
  | 'BACKUP'
  | 'SETTINGS'
  | 'SHEET';

export interface LogEntry {
  action: string;
  module: LogModule;
  description: string;
  oldValue?: string;
  newValue?: string;
  entityId?: string;
}

/**
 * Shared activity logger. Id, timestamp and acting user are filled in
 * automatically. The log is append-only: nothing in the app edits or deletes
 * an entry once written.
 */
export const activityLogger = {
  async log(entry: LogEntry): Promise<void> {
    try {
      const log: ActivityLog = {
        id: newId(),
        timestamp: nowISO(),
        userId: useSessionStore.getState().settings.activeUserId,
        ...entry,
      };
      const logs = useDataStore.getState().data.activityLogs;
      await useDataStore.getState().commit({ activityLogs: upserted(logs, log) });
    } catch (e) {
      // A failed log write must never undo or block the action that was just saved.
      console.warn('activity log failed', e);
    }
  },
};
