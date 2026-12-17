import type { CommissionConfig, CommissionMethod } from '@/types';
import { D, money, parseDecimal, type DecimalInput } from './decimal';

export const COMMISSION_METHODS: CommissionMethod[] = [
  'FIXED',
  'PER_KG',
  'PER_THAAR',
  'PERCENT',
];

export interface CommissionBase {
  netKg: DecimalInput;
  thaarCount: number;
  bananaValue: DecimalInput;
}

/** Commission amount (rounded half-up to paise) for a configuration. */
export function calcCommission(config: CommissionConfig, base: CommissionBase): string {
  const value = D(config.value);
  switch (config.method) {
    case 'FIXED':
      return money(value);
    case 'PER_KG':
      return money(value.times(base.netKg));
    case 'PER_THAAR':
      return money(value.times(base.thaarCount));
    case 'PERCENT':
      return money(D(base.bananaValue).times(value).dividedBy(100));
  }
}

/** Returns an i18n error key, or null when the configuration is valid. */
export function validateCommission(method: CommissionMethod, valueText: string): string | null {
  const parsed = parseDecimal(valueText);
  if (parsed === null) return 'err.amountInvalid';
  if (method === 'PERCENT' && D(parsed).gt(100)) return 'err.percentTooLarge';
  return null;
}

export const NO_COMMISSION: CommissionConfig = { method: 'FIXED', value: '0' };
