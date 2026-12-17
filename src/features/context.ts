import { useDataStore } from '@/stores/dataStore';
import { useSessionStore } from '@/stores/sessionStore';
import type { DataSnapshot, User } from '@/types';
import { AppError } from '@/utils/errors';
import { can, type Permission } from '@/utils/permissions';

export const getData = (): DataSnapshot => useDataStore.getState().data;

/** Persist whole collections together; rolls back in memory if saving fails. */
export const commit = (patch: Partial<DataSnapshot>): Promise<void> =>
  useDataStore.getState().commit(patch);

export function getActor(): User | undefined {
  const { activeUserId } = useSessionStore.getState().settings;
  return getData().users.find((u) => u.id === activeUserId && u.active);
}

/** The signed-in local profile, checked against a permission. */
export function requireActor(permission?: Permission): User {
  const actor = getActor();
  if (!actor) throw new AppError('err.noUser');
  if (permission && !can(actor.role, permission)) throw new AppError('err.forbidden');
  return actor;
}

export const requireText = (value: string | undefined, key = 'err.required'): string => {
  const v = (value ?? '').trim();
  if (v === '') throw new AppError(key);
  return v;
};

export const optionalText = (value: string | undefined): string | undefined => {
  const v = (value ?? '').trim();
  return v === '' ? undefined : v;
};
