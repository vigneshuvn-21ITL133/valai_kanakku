import type { ExpenseAllocation } from '@/types';
import { sum, type DecimalInput } from './decimal';

export interface ExpenseLike {
  id: string;
  amount: DecimalInput;
  allocation: ExpenseAllocation;
}

export interface AllocationTotals {
  farmer: string;
  broker: string;
  incharge: string;
  /** Recorded but not deducted from anyone. */
  separate: string;
  total: string;
  /** Expense ids that appeared more than once in the input (ignored after the first). */
  duplicateIds: string[];
}

/**
 * Sum expenses per bearer. Every expense carries exactly ONE allocation, and an
 * id that appears twice is counted only once, so nothing can be deducted twice.
 */
export function allocateExpenses(expenses: ExpenseLike[]): AllocationTotals {
  const seen = new Set<string>();
  const duplicateIds: string[] = [];
  const unique: ExpenseLike[] = [];
  for (const e of expenses) {
    if (seen.has(e.id)) {
      duplicateIds.push(e.id);
      continue;
    }
    seen.add(e.id);
    unique.push(e);
  }
  const by = (a: ExpenseAllocation) =>
    sum(unique.filter((e) => e.allocation === a).map((e) => e.amount));
  const farmer = by('FARMER');
  const broker = by('BROKER');
  const incharge = by('INCHARGE');
  const separate = by('NONE');
  return {
    farmer: farmer.toFixed(),
    broker: broker.toFixed(),
    incharge: incharge.toFixed(),
    separate: separate.toFixed(),
    total: farmer.plus(broker).plus(incharge).plus(separate).toFixed(),
    duplicateIds,
  };
}
