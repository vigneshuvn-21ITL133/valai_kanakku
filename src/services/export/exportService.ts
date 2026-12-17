import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { emptyData } from '@/constants/collections';
import { commit, getData, requireActor } from '@/features/context';
import { activityLogger } from '@/services/logger/activityLogger';
import { buildBackup, validateBackup, type BackupCheck } from '@/services/backup/backup';
import { useSessionStore } from '@/stores/sessionStore';
import type { ActivityLog } from '@/types';
import { fileStamp } from '@/utils/dates';
import { toCsv } from '@/utils/csv';
import { backupsDir, readTextFile, saveTextFile, shareFile, writeCacheFile } from './files';

const appVersion = () => Constants.expoConfig?.version ?? '1.0.0';

/** Export every record as one JSON file and open the share sheet. */
export async function exportBackup(): Promise<void> {
  requireActor('manageBackup');
  const { settings } = useSessionStore.getState();
  const backup = buildBackup(getData(), settings, appVersion());
  const name = `vazhaikanakku-backup-${fileStamp()}.json`;
  const uri = writeCacheFile(name, JSON.stringify(backup, null, 2));
  await useSessionStore.getState().update({ lastBackupAt: backup.exportedAt });
  await activityLogger.log({
    action: 'BACKUP_EXPORTED',
    module: 'BACKUP',
    description: 'All data exported as a JSON backup',
    newValue: name,
  });
  await shareFile(uri, 'application/json', name);
}

/** Share rows as a CSV file (UTF-8 with BOM so Excel shows Tamil correctly). */
export async function exportCsv(
  baseName: string,
  columns: string[],
  rows: string[][],
): Promise<void> {
  const name = `${baseName}-${fileStamp()}.csv`;
  const uri = writeCacheFile(name, toCsv(columns, rows));
  await shareFile(uri, 'text/csv', name);
}

export async function exportLogsJson(logs: ActivityLog[]): Promise<void> {
  const name = `vazhaikanakku-activity-${fileStamp()}.json`;
  const uri = writeCacheFile(name, JSON.stringify(logs, null, 2));
  await shareFile(uri, 'application/json', name);
}

export type PickedBackup =
  | { picked: false }
  | { picked: true; check: BackupCheck };

/** Let the user choose a backup file and validate it. Nothing is changed yet. */
export async function pickBackupFile(): Promise<PickedBackup> {
  requireActor('manageBackup');
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets[0]) return { picked: false };

  let parsed: unknown;
  try {
    parsed = JSON.parse(await readTextFile(result.assets[0].uri));
  } catch {
    return { picked: true, check: { ok: false, error: 'err.backupNotVazhai' } };
  }
  return { picked: true, check: validateBackup(parsed) };
}

/** Keep a safety copy of the current data inside the app before it is replaced. */
function savePreChangeBackup(prefix: string): string {
  const backup = buildBackup(getData(), useSessionStore.getState().settings, appVersion());
  return saveTextFile(backupsDir(), `${prefix}-${fileStamp()}.json`, JSON.stringify(backup));
}

/** Replace all data with a previously validated backup (after saving a safety copy). */
export async function restoreBackup(check: Extract<BackupCheck, { ok: true }>): Promise<void> {
  requireActor('manageBackup');
  savePreChangeBackup('pre-restore');
  await commit(check.backup.collections);
  await activityLogger.log({
    action: 'BACKUP_RESTORED',
    module: 'BACKUP',
    description: `Data restored from backup exported ${check.backup.exportedAt}`,
  });
}

/** Erase all records. A safety copy is saved first; the caller must have confirmed twice. */
export async function clearAllData(): Promise<void> {
  requireActor('manageBackup');
  savePreChangeBackup('pre-clear');
  await commit(emptyData());
  await useSessionStore.getState().update({ activeUserId: undefined });
  await activityLogger.log({
    action: 'DATA_CLEARED',
    module: 'BACKUP',
    description: 'All records were cleared (a safety copy was saved first)',
  });
}
