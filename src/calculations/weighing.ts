import { D, parseDecimal, sum } from './decimal';

/** Core business rule: one slot holds exactly five Thaars. */
export const THAARS_PER_SLOT = 5;

export interface WeightLike {
  thaarNo: number;
  weightKg: string;
}

export function slotGross(entries: WeightLike[]): string {
  return sum(entries.map((e) => e.weightKg)).toFixed();
}

/** Thaar numbers a slot owns, given where it starts. */
export function thaarRange(firstThaarNo: number): { first: number; last: number } {
  return { first: firstThaarNo, last: firstThaarNo + THAARS_PER_SLOT - 1 };
}

/** Next Thaar number to assign inside a slot (sequential, no gaps). */
export function nextThaarNoInSlot(firstThaarNo: number, entries: WeightLike[]): number {
  return firstThaarNo + entries.length;
}

/** Where the next slot must start so numbering stays sequential across the harvest. */
export function nextSlotStart(allEntries: WeightLike[]): number {
  return allEntries.reduce((max, e) => Math.max(max, e.thaarNo), 0) + 1;
}

export function isSlotFull(entries: WeightLike[]): boolean {
  return entries.length >= THAARS_PER_SLOT;
}

/** A completed slot must contain exactly five Thaar entries, numbered consecutively. */
export function isValidCompletedSlot(firstThaarNo: number, entries: WeightLike[]): boolean {
  if (entries.length !== THAARS_PER_SLOT) return false;
  const nos = entries.map((e) => e.thaarNo).sort((a, b) => a - b);
  return nos.every((n, i) => n === firstThaarNo + i);
}

/** i18n error keys returned by validation helpers. */
export type WeightError = 'err.weightInvalid' | 'err.weightPositive' | 'err.weightTooLarge';

/** Validate typed weight text. Returns the normalised weight or an error key. */
export function validateWeightText(
  text: string,
): { ok: true; value: string } | { ok: false; error: WeightError } {
  const parsed = parseDecimal(text, { maxDecimals: 3 });
  if (parsed === null) return { ok: false, error: 'err.weightInvalid' };
  if (!D(parsed).gt(0)) return { ok: false, error: 'err.weightPositive' };
  // A single banana bunch above 200 KG is almost certainly a typing error.
  if (D(parsed).gt(200)) return { ok: false, error: 'err.weightTooLarge' };
  return { ok: true, value: parsed };
}
