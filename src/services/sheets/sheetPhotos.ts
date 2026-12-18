import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { AppError } from '@/utils/errors';

const photosDir = () => new Directory(Paths.document, 'sheet-photos');

export interface PickedPhoto {
  uri: string; // temporary cache copy, shown as a preview until the record is confirmed
  name: string;
}

/** Let the user choose a photo of the paper slip. Returns undefined if cancelled. */
export async function pickSheetPhoto(): Promise<PickedPhoto | undefined> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets[0]) return undefined;
  const asset = result.assets[0];
  return { uri: asset.uri, name: asset.name };
}

const extensionOf = (name: string): string => {
  const m = /\.([A-Za-z0-9]{2,5})$/.exec(name);
  return m ? m[1].toLowerCase() : 'jpg';
};

/** Copy the chosen photo into private app storage. Returns the stored file name. */
export function storeSheetPhoto(id: string, picked: PickedPhoto): string {
  const dir = photosDir();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const fileName = `${id}.${extensionOf(picked.name)}`;
  const source = new File(picked.uri);
  if (!source.exists) throw new AppError('err.fileMissing');
  const target = new File(dir, fileName);
  if (target.exists) target.delete();
  source.copy(target);
  return fileName;
}

export const sheetPhotoUri = (fileName: string): string => new File(photosDir(), fileName).uri;

export const sheetPhotoExists = (fileName: string): boolean => new File(photosDir(), fileName).exists;

/** Remove a stored photo (used only if saving the record fails after the copy). */
export function discardSheetPhoto(fileName: string): void {
  try {
    const f = new File(photosDir(), fileName);
    if (f.exists) f.delete();
  } catch {
    // best effort
  }
}
