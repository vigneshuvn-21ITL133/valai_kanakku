import { Directory, File, Paths } from 'expo-file-system';
import { createJsonStore, type FileAdapter } from './jsonStore';

/** All records live under the app's private document directory (not a project folder). */
const root = new Directory(Paths.document, 'local-data');

export const expoFileAdapter: FileAdapter = {
  async init() {
    if (!root.exists) root.create({ intermediates: true, idempotent: true });
  },
  async read(name) {
    const file = new File(root, name);
    return file.exists ? await file.text() : null;
  },
  async write(name, text) {
    const file = new File(root, name);
    if (!file.exists) file.create({ intermediates: true });
    file.write(text);
  },
  async remove(name) {
    const file = new File(root, name);
    if (file.exists) file.delete();
  },
  async rename(from, to) {
    const source = new File(root, from);
    const target = new File(root, to);
    if (target.exists) target.delete();
    source.move(target);
  },
};

export const jsonStore = createJsonStore(expoFileAdapter);
