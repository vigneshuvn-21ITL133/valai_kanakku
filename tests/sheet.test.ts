import { describe, expect, test } from 'bun:test';
import { calculateSheet, isValidTime, validateRow } from '@/calculations/sheet';
import { validateBackup } from '@/services/backup/backup';

const rows = [
  { count: '1', thaarCount: '5', weightKg: '80', quality: 'FIRST' as const },
  { count: '2', thaarCount: '5', weightKg: '40', quality: 'SECOND' as const },
  { count: '3', thaarCount: '5', weightKg: '60', quality: 'FIRST' as const },
];

describe('uploaded sheet calculation', () => {
  test('README worked example: 148 KG and ₹7,400 at ₹50', () => {
    const r = calculateSheet(rows, '2', '50');
    expect(r.totalCount).toBe('6');
    expect(r.totalThaarCount).toBe('15');
    expect(r.grossKg).toBe('180');
    expect(r.firstKg).toBe('140');
    expect(r.secondCountedKg).toBe('20');
    expect(r.adjustedGrossKg).toBe('160');
    expect(r.deductionKg).toBe('12');
    expect(r.finalKg).toBe('148');
    expect(r.finalPrice).toBe('7400.00');
  });
  test('2.5 KG deduction uses Count, not Thaar count', () => {
    const r = calculateSheet(rows, '2.5', '50');
    expect(r.deductionKg).toBe('15');
    expect(r.finalKg).toBe('145');
    expect(r.finalPrice).toBe('7250.00');
  });
  test('decimal safe and tolerant of empty input', () => {
    const r = calculateSheet([{ count: '1', thaarCount: '1', weightKg: '10.1', quality: 'FIRST' }, { count: '', thaarCount: '', weightKg: 'x', quality: 'SECOND' }], '2', '0.1');
    expect(r.finalKg).toBe('8.1');
    expect(r.finalPrice).toBe('0.81');
    expect(calculateSheet([], '2', '').finalPrice).toBe('0.00');
  });
  test('row and time validation', () => {
    expect(validateRow(rows[0])).toEqual([]);
    expect(validateRow({ ...rows[0], count: '1.5' })).toEqual(['count']);
    expect(validateRow({ count: '0', thaarCount: '', weightKg: '-1', quality: 'FIRST' }).sort()).toEqual(['count', 'thaarCount', 'weight']);
    expect(isValidTime('07:30')).toBe(true);
    expect(isValidTime('24:00')).toBe(false);
  });
  test('older backups without uploaded sheets still validate', () => {
    const empty = Object.fromEntries(
      ['users','farms','varieties','brokers','incharges','harvests','slots','thaars','deductionRules','dailyRates','commissions','expenses','settlements','confirmations','invoices','payments','activityLogs'].map((k) => [k, []]),
    );
    const check = validateBackup({ format: 'vazhaikanakku-backup', formatVersion: 1, exportedAt: new Date().toISOString(), collections: empty });
    expect(check.ok).toBe(true);
  });
});

import { isFinalWeightAllowed } from '@/calculations/sheet';
import { isNetWeightAllowed } from '@/calculations/settlement';

describe('final weight validation (issue #11, section 1)', () => {
  test('sheet: deduction above adjusted gross is rejected, zero and positive allowed', () => {
    const one = (w: string) => [{ count: '3', thaarCount: '5', weightKg: w, quality: 'FIRST' as const }];
    const negative = calculateSheet(one('5'), '2', '50'); // 5 - 6 = -1
    const zero = calculateSheet(one('6'), '2', '50');
    const positive = calculateSheet(one('7'), '2', '50');
    expect(negative.finalKg).toBe('-1');
    expect(isFinalWeightAllowed(negative.finalKg)).toBe(false);
    expect(isFinalWeightAllowed(zero.finalKg)).toBe(true);
    expect(isFinalWeightAllowed(positive.finalKg)).toBe(true);
  });
  test('settlement: negative, zero and positive net weight', () => {
    expect(isNetWeightAllowed({ netKg: '-0.001' })).toBe(false);
    expect(isNetWeightAllowed({ netKg: '0' })).toBe(true);
    expect(isNetWeightAllowed({ netKg: '12.5' })).toBe(true);
  });
});
