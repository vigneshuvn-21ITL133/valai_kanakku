import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '@/components/Feedback';
import { useDataStore } from '@/stores/dataStore';
import { useSessionStore } from '@/stores/sessionStore';
import type { DataSnapshot, Language, User } from '@/types';
import { isAppError } from '@/utils/errors';
import { can, type Permission } from '@/utils/permissions';

export const useData = (): DataSnapshot => useDataStore((s) => s.data);

export function useActiveUser(): User | undefined {
  const users = useDataStore((s) => s.data.users);
  const id = useSessionStore((s) => s.settings.activeUserId);
  return users.find((u) => u.id === id && u.active);
}

export function useCan(permission: Permission): boolean {
  return can(useActiveUser()?.role, permission);
}

export const useLang = (): Language => useSessionStore((s) => s.settings.language);

/**
 * Run a business action. Known rule violations (AppError) are shown as a
 * translated message; the result is `undefined` when the action failed.
 */
export function useRun() {
  const { t } = useTranslation();
  const toast = useToast();
  return useCallback(
    async <T>(action: () => Promise<T>): Promise<T | undefined> => {
      try {
        return await action();
      } catch (e) {
        if (isAppError(e)) {
          toast(t(e.key, e.params ?? {}));
        } else {
          console.error(e);
          toast(t('err.unexpected'));
        }
        return undefined;
      }
    },
    [t, toast],
  );
}
