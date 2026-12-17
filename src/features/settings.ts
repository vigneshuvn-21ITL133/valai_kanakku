import { activityLogger } from '@/services/logger/activityLogger';
import { useSessionStore } from '@/stores/sessionStore';
import type { Language } from '@/types';

export async function setLanguage(language: Language): Promise<void> {
  const previous = useSessionStore.getState().settings.language;
  if (previous === language) return;
  await useSessionStore.getState().update({ language });
  await activityLogger.log({
    action: 'LANGUAGE_CHANGED',
    module: 'SETTINGS',
    description: 'App language changed',
    oldValue: previous,
    newValue: language,
  });
}
