import type { SheetDeduction, SheetQuality } from '@/types';
import { D, kg, money, parseDecimal, sum } from './decimal';

export const DEDUCTION_OPTIONS: SheetDeduction[] = ['2', '2.5'];

export interface SheetRowInput {
  count: string;
  thaarCount: string;
  weightKg: string;
  quality: SheetQuality;
}

export interface SheetResult {
  totalCount: string;
  totalThaarCount: string;
  grossKg: string;
  firstKg: string;
  secondKg: string;
  /** Second-grade weight after halving. */
  secondCountedKg: string;
  adjustedGrossKg: string;
  deductionKg: string;
  finalKg: string;
  finalPrice: string;
}

const num = (text: string): string => parseDecimal(text) ?? '0';

/**
 * Paper-slip rules:
 *  adjusted gross = first-grade weight + second-grade weight / 2
 *  deduction      = total Count x (2 or 2.5 KG)   (Thaar count is NOT the multiplier)
 *  final weight   = adjusted gross - deduction
 *  final price    = final weight x rate per KG
 * Invalid or empty cells count as 0 so the live preview never throws.
 */
export function calculateSheet(
  rows: SheetRowInput[],
  deductionPerCount: SheetDeduction | string,
  ratePerKg: string,
): SheetResult {
  const first = sum(rows.filter((r) => r.quality === 'FIRST').map((r) => num(r.weightKg)));
  const second = sum(rows.filter((r) => r.quality === 'SECOND').map((r) => num(r.weightKg)));
  const secondCounted = second.div(2);
  const adjusted = first.plus(secondCounted);
  const totalCount = sum(rows.map((r) => num(r.count)));
  const deduction = totalCount.times(num(String(deductionPerCount)));
  const finalKg = adjusted.minus(deduction);
  return {
    totalCount: totalCount.toFixed(),
    totalThaarCount: sum(rows.map((r) => num(r.thaarCount))).toFixed(),
    grossKg: kg(first.plus(second)),
    firstKg: kg(first),
    secondKg: kg(second),
    secondCountedKg: kg(secondCounted),
    adjustedGrossKg: kg(adjusted),
    deductionKg: kg(deduction),
    finalKg: kg(finalKg),
    finalPrice: money(D(kg(finalKg)).times(num(ratePerKg))),
  };
}

/** A final weight below zero is never a valid record. Zero is allowed. */
export const isFinalWeightAllowed = (finalKg: string): boolean => !D(finalKg).isNegative();

export type RowIssue = 'count' | 'thaarCount' | 'weight';

/** Validate one typed row. Count and Thaar count are whole numbers; weight has up to 3 decimals. */
export function validateRow(row: SheetRowInput): RowIssue[] {
  const issues: RowIssue[] = [];
  const int = (t: string) => /^\d+$/.test(t.trim());
  if (!int(row.count) || D(row.count).lte(0)) issues.push('count');
  if (!int(row.thaarCount) || D(row.thaarCount).lte(0)) issues.push('thaarCount');
  const w = parseDecimal(row.weightKg, { maxDecimals: 3 });
  if (w === null || D(w).lte(0) || D(w).gt(100000)) issues.push('weight');
  return issues;
}

export const isValidTime = (t: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(t.trim());
