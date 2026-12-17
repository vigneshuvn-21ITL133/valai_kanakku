import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { AppError } from '@/utils/errors';

/** Directories inside the app's private storage. */
export const invoicesDir = () => new Directory(Paths.document, 'invoices');
export const backupsDir = () => new Directory(Paths.document, 'backups');

function ensure(dir: Directory): Directory {
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Write a text file to a private folder and return its URI. */
export function saveTextFile(dir: Directory, name: string, text: string): string {
  const file = new File(ensure(dir), name);
  if (!file.exists) file.create({ intermediates: true });
  file.write(text);
  return file.uri;
}

/** Write a temporary text file (cache) used only to hand data to the share sheet. */
export function writeCacheFile(name: string, text: string): string {
  const file = new File(Paths.cache, name);
  if (!file.exists) file.create({ intermediates: true });
  file.write(text);
  return file.uri;
}

export async function readTextFile(uri: string): Promise<string> {
  return await new File(uri).text();
}

/** Copy a generated file (e.g. printed PDF) into a private folder under a chosen name. */
export function copyInto(dir: Directory, name: string, sourceUri: string): string {
  const target = new File(ensure(dir), name);
  if (target.exists) target.delete();
  new File(sourceUri).copy(target);
  return target.uri;
}

export async function shareFile(uri: string, mimeType: string, title: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new AppError('err.sharingUnavailable');
  await Sharing.shareAsync(uri, { mimeType, dialogTitle: title });
}
