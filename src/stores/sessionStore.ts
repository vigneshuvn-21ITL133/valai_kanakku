import { create } from 'zustand';
import { SETTINGS_FILE } from '@/constants/collections';
import { jsonStore } from '@/services/storage/expoAdapter';
import type { Language, Settings } from '@/types';
import { nowISO } from '@/utils/id';

function defaultSettings(language: Language): Settings {
  return { id: 'app', language, createdAt: nowISO() };
}

interface SessionState {
  loaded: boolean;
  settings: Settings;
  load(deviceLanguage: Language): Promise<void>;
  update(patch: Partial<Omit<Settings, 'id' | 'createdAt'>>): Promise<void>;
}

export const useSessionStore = create<SessionState>()((set, get) => ({
  loaded: false,
  settings: defaultSettings('en'),

  async load(deviceLanguage) {
    let settings = defaultSettings(deviceLanguage);
    try {
      const { items } = await jsonStore.readCollection<Settings>(SETTINGS_FILE);
      if (items[0]) settings = items[0];
    } catch {
      // unreadable settings are not worth blocking the app; start from defaults
    }
    set({ settings, loaded: true });
  },

  async update(patch) {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    await jsonStore.writeCollection(SETTINGS_FILE, [next]);
  },
}));
