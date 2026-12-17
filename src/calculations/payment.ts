import { D, sum, type DecimalInput } from './decimal';

export type PaymentStatus = 'PENDING' | 'PARTIAL' | 'PAID';

export interface PaymentSummary {
  paid: string;
  balance: string;
  status: PaymentStatus;
}

/** Payments received vs. the farmer's final amount. Balance never goes below zero. */
export function paymentSummary(
  finalAmount: DecimalInput,
  payments: { amount: DecimalInput }[],
): PaymentSummary {
  const paid = sum(payments.map((p) => p.amount));
  const owed = D(finalAmount);
  const balance = owed.minus(paid);
  const clamped = balance.isNegative() ? D(0) : balance;
  let status: PaymentStatus;
  if (paid.lte(0)) status = owed.lte(0) ? 'PAID' : 'PENDING';
  else status = clamped.gt(0) ? 'PARTIAL' : 'PAID';
  return { paid: paid.toFixed(2), balance: clamped.toFixed(2), status };
}
