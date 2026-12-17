import { randomUUID } from 'expo-crypto';

/** UUID v4 used as the identity of every record. */
export const newId = (): string => randomUUID();

export const nowISO = (): string => new Date().toISOString();
