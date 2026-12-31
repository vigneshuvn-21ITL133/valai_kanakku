import { describe, expect, test } from 'bun:test';
import { calcCommission, validateCommission } from '@/calculations/commission';
import { formatRupees, money, parseDecimal } from '@/calculations/decimal';
import { allocateExpenses } from '@/calculations/expenses';
import { paymentSummary } from '@/calculations/payment';
import { calculateSettlement, isSettlementStale, type SettlementInput } from '@/calculations/settlement';
import {
  isValidCompletedSlot,
  nextSlotStart,
  nextThaarNoInSlot,
  slotGross,
  validateWeightText,
} from '@/calculations/weighing';

/** The worked example from the README: 5 Thaars, 50 KG, 2 KG deduction, ₹50/KG. */
const readmeInput = (): SettlementInput => ({
  slots: [
    {
      slotNo: 1,
      thaars: [
        { thaarNo: 1, weightKg: '10' },
        { thaarNo: 2, weightKg: '8' },
        { thaarNo: 3, weightKg: '12' },
        { thaarNo: 4, weightKg: '9' },
        { thaarNo: 5, weightKg: '11' },
      ],
    },
  ],
  kgPerThaar: '2',
  manualAdjustmentKg: '0',
  ratePerKg: '50',
  brokerCommission: { method: 'FIXED', value: '100' },
  inchargeCommission: { method: 'FIXED', value: '50' },
  expenses: [
    { id: 'e1', category: 'TEA', amount: '100', allocation: 'FARMER', paidTo: 'Shop', paidBy: 'Incharge' },
    { id: 'e2', category: 'OTHER', amount: '50', allocation: 'FARMER', paidTo: 'X', paidBy: 'Incharge' },
  ],
  farmerCredits: '0',
});

describe('settlement engine', () => {
  test('matches the README worked example exactly', () => {
    const s = calculateSettlement(readmeInput());
    expect(s.thaarCount).toBe(5);
    expect(s.grossKg).toBe('50');
    expect(s.deductionKg).toBe('10');
    expect(s.netKg).toBe('40');
    expect(s.bananaValue).toBe('2000.00');
    expect(s.brokerCommission).toBe('100.00');
    expect(s.inchargeCommission).toBe('50.00');
    expect(s.farmerExpenses).toBe('150.00');
    expect(s.finalAmount).toBe('1700.00');
    expect(s.warnings).toEqual([]);
  });

  test('slot lines carry gross, deduction and net', () => {
    const s = calculateSettlement(readmeInput());
    expect(s.slots[0]).toMatchObject({ grossKg: '50', deductionKg: '10', netKg: '40', thaarCount: 5 });
  });

  test('uses decimal arithmetic (0.1 + 0.2 style errors cannot occur)', () => {
    const input = readmeInput();
    input.slots = [
      {
        slotNo: 1,
        thaars: [
          { thaarNo: 1, weightKg: '0.1' },
          { thaarNo: 2, weightKg: '0.2' },
        ],
      },
    ];
    input.kgPerThaar = '0';
    input.expenses = [];
    input.brokerCommission = { method: 'FIXED', value: '0' };
    input.inchargeCommission = { method: 'FIXED', value: '0' };
    const s = calculateSettlement(input);
    expect(s.grossKg).toBe('0.3');
    expect(s.netKg).toBe('0.3');
  });

  test('different broker deductions give different net weight', () => {
    const a = calculateSettlement({ ...readmeInput(), kgPerThaar: '2' });
    const b = calculateSettlement({ ...readmeInput(), kgPerThaar: '2.5' });
    expect(a.netKg).toBe('40');
    expect(b.netKg).toBe('37.5');
    expect(b.bananaValue).toBe('1875.00');
  });

  test('manual adjustment adds to the deduction and is shown separately', () => {
    const s = calculateSettlement({ ...readmeInput(), manualAdjustmentKg: '1.5' });
    expect(s.slotDeductionKg).toBe('10');
    expect(s.manualAdjustmentKg).toBe('1.5');
    expect(s.deductionKg).toBe('11.5');
    expect(s.netKg).toBe('38.5');
  });

  test('multiple slots are summed', () => {
    const input = readmeInput();
    input.slots.push({
      slotNo: 2,
      thaars: [
        { thaarNo: 6, weightKg: '10' },
        { thaarNo: 7, weightKg: '10' },
        { thaarNo: 8, weightKg: '10' },
        { thaarNo: 9, weightKg: '10' },
        { thaarNo: 10, weightKg: '10' },
      ],
    });
    const s = calculateSettlement(input);
    expect(s.slotCount).toBe(2);
    expect(s.thaarCount).toBe(10);
    expect(s.grossKg).toBe('100');
    expect(s.deductionKg).toBe('20');
    expect(s.netKg).toBe('80');
  });

  test('credits increase the farmer amount', () => {
    const s = calculateSettlement({ ...readmeInput(), farmerCredits: '25.50' });
    expect(s.finalAmount).toBe('1725.50');
  });

  test('negative result raises a warning instead of crashing', () => {
    const input = readmeInput();
    input.expenses = [
      { id: 'big', category: 'LABOUR', amount: '5000', allocation: 'FARMER', paidTo: 'A', paidBy: 'B' },
    ];
    const s = calculateSettlement(input);
    expect(s.finalAmount).toBe('-3150.00');
    expect(s.warnings).toContain('warn.negativeFinal');
  });

  test('staleness detects changed inputs', () => {
    const a = calculateSettlement(readmeInput());
    const changed = readmeInput();
    changed.ratePerKg = '51';
    expect(isSettlementStale(calculateSettlement(readmeInput()), a)).toBe(false);
    expect(isSettlementStale(calculateSettlement(changed), a)).toBe(true);
  });
});

describe('commission', () => {
  const base = { netKg: '40', thaarCount: 5, bananaValue: '2000' };
  test('all four methods', () => {
    expect(calcCommission({ method: 'FIXED', value: '100' }, base)).toBe('100.00');
    expect(calcCommission({ method: 'PER_KG', value: '2.5' }, base)).toBe('100.00');
    expect(calcCommission({ method: 'PER_THAAR', value: '20' }, base)).toBe('100.00');
    expect(calcCommission({ method: 'PERCENT', value: '5' }, base)).toBe('100.00');
  });
  test('rounds half-up to paise', () => {
    expect(calcCommission({ method: 'PERCENT', value: '2.5' }, { ...base, bananaValue: '33.33' })).toBe('0.83');
  });
  test('validation', () => {
    expect(validateCommission('PERCENT', '101')).toBe('err.percentTooLarge');
    expect(validateCommission('FIXED', 'abc')).toBe('err.amountInvalid');
    expect(validateCommission('PERCENT', '10')).toBeNull();
  });
});

describe('expense allocation', () => {
  test('each bearer is summed separately', () => {
    const t = allocateExpenses([
      { id: '1', amount: '100', allocation: 'FARMER' },
      { id: '2', amount: '40', allocation: 'BROKER' },
      { id: '3', amount: '10', allocation: 'INCHARGE' },
      { id: '4', amount: '5', allocation: 'NONE' },
    ]);
    expect(t).toMatchObject({ farmer: '100', broker: '40', incharge: '10', separate: '5', total: '155' });
  });
  test('an expense id seen twice is deducted only once', () => {
    const t = allocateExpenses([
      { id: '1', amount: '100', allocation: 'FARMER' },
      { id: '1', amount: '100', allocation: 'FARMER' },
    ]);
    expect(t.farmer).toBe('100');
    expect(t.duplicateIds).toEqual(['1']);
  });
  test('broker-allocated expense reduces broker commission, not the farmer amount', () => {
    const input = readmeInput();
    input.expenses = [
      { id: 'b', category: 'FOOD', amount: '30', allocation: 'BROKER', paidTo: 'A', paidBy: 'B' },
    ];
    const s = calculateSettlement(input);
    expect(s.finalAmount).toBe('1850.00');
    expect(s.brokerNetCommission).toBe('70.00');
  });
});

describe('weighing rules', () => {
  const e = (n: number, w = '10') => ({ thaarNo: n, weightKg: w });
  test('slot gross', () => {
    expect(slotGross([e(1, '10'), e(2, '8'), e(3, '12'), e(4, '9'), e(5, '11')])).toBe('50');
  });
  test('a completed slot has exactly five consecutive Thaars', () => {
    expect(isValidCompletedSlot(1, [e(1), e(2), e(3), e(4), e(5)])).toBe(true);
    expect(isValidCompletedSlot(1, [e(1), e(2), e(3), e(4)])).toBe(false);
    expect(isValidCompletedSlot(1, [e(1), e(2), e(3), e(4), e(6)])).toBe(false);
    expect(isValidCompletedSlot(6, [e(6), e(7), e(8), e(9), e(10)])).toBe(true);
  });
  test('Thaar numbers stay sequential, even after an incomplete slot', () => {
    expect(nextThaarNoInSlot(6, [e(6), e(7)])).toBe(8);
    // slot 2 closed early with Thaars 6,7,8 -> slot 3 starts at 9
    expect(nextSlotStart([e(1), e(2), e(3), e(4), e(5), e(6), e(7), e(8)])).toBe(9);
    expect(nextSlotStart([])).toBe(1);
  });
  test('weight validation', () => {
    expect(validateWeightText('12.5')).toEqual({ ok: true, value: '12.5' });
    expect(validateWeightText('12,5')).toEqual({ ok: true, value: '12.5' });
    expect(validateWeightText('abc')).toMatchObject({ ok: false, error: 'err.weightInvalid' });
    expect(validateWeightText('0')).toMatchObject({ ok: false, error: 'err.weightPositive' });
    expect(validateWeightText('-4')).toMatchObject({ ok: false, error: 'err.weightInvalid' });
    expect(validateWeightText('500')).toMatchObject({ ok: false, error: 'err.weightTooLarge' });
    expect(validateWeightText('1.2345')).toMatchObject({ ok: false, error: 'err.weightInvalid' });
  });
});

describe('payments', () => {
  test('pending, partial and paid', () => {
    expect(paymentSummary('1700', [])).toEqual({ paid: '0.00', balance: '1700.00', status: 'PENDING' });
    expect(paymentSummary('1700', [{ amount: '500' }])).toEqual({
      paid: '500.00',
      balance: '1200.00',
      status: 'PARTIAL',
    });
    expect(paymentSummary('1700', [{ amount: '500' }, { amount: '1200' }])).toEqual({
      paid: '1700.00',
      balance: '0.00',
      status: 'PAID',
    });
  });
});

describe('number helpers', () => {
  test('parseDecimal', () => {
    expect(parseDecimal(' 7.50 ')).toBe('7.5');
    expect(parseDecimal('.5')).toBe('0.5');
    expect(parseDecimal('1e5')).toBeNull();
    expect(parseDecimal('-1')).toBeNull();
    expect(parseDecimal('-1', { allowNegative: true })).toBe('-1');
  });
  test('money and Indian grouping', () => {
    expect(money('1699.995')).toBe('1700.00');
    expect(formatRupees('1700')).toBe('₹1,700.00');
    expect(formatRupees('123456.5')).toBe('₹1,23,456.50');
    expect(formatRupees('-1250')).toBe('-₹1,250.00');
    expect(formatRupees('0')).toBe('₹0.00');
  });
});

describe('settlement staleness from complete inputs (issue #11, section 4)', () => {
  const base = () => readmeInput();
  const stored = () => calculateSettlement(base());
  const stale = (change: (i: SettlementInput) => void) => {
    const i = base();
    change(i);
    return isSettlementStale(calculateSettlement(i), stored());
  };
  const withExpenses = (): SettlementInput => ({
    ...base(),
    expenses: [{ id: 'e1', category: 'TEA', amount: '100', allocation: 'FARMER', paidTo: 'Shop', paidBy: 'Ravi' }],
  });

  test('unchanged input is not stale, and the fingerprint is deterministic', () => {
    expect(isSettlementStale(calculateSettlement(base()), stored())).toBe(false);
  });
  test('swapping two Thaar weights with the same totals is stale', () => {
    expect(stale((i) => { const t = i.slots[0].thaars; [t[0].weightKg, t[1].weightKg] = [t[1].weightKg, t[0].weightKg]; })).toBe(true);
  });
  test('different weights with the same total are stale', () => {
    expect(stale((i) => { i.slots[0].thaars[0].weightKg = '11'; i.slots[0].thaars[1].weightKg = '7'; })).toBe(true);
  });
  test('same-amount expense changes are stale when they are relevant', () => {
    const stored2 = calculateSettlement(withExpenses());
    const changed = (patch: Partial<SettlementInput['expenses'][number]>) => {
      const i = withExpenses();
      i.expenses[0] = { ...i.expenses[0], ...patch };
      return isSettlementStale(calculateSettlement(i), stored2);
    };
    expect(changed({ category: 'FOOD' })).toBe(true);
    expect(changed({ paidTo: 'Other shop' })).toBe(true);
    expect(changed({ paidBy: 'Mani' })).toBe(true);
    expect(changed({ slotNo: 1 })).toBe(true);
  });
  test('commission configuration, rate, adjustment and credits changes are stale', () => {
    expect(stale((i) => { i.ratePerKg = '51'; })).toBe(true);
    expect(stale((i) => { i.manualAdjustmentKg = '1'; })).toBe(true);
    expect(stale((i) => { i.farmerCredits = '10'; })).toBe(true);
    expect(stale((i) => { i.brokerCommission = { method: 'FIXED', value: '100.00' }; })).toBe(false); // same value, formatted differently
    expect(stale((i) => { i.brokerCommission = { method: 'PER_THAAR', value: '20' }; })).toBe(true); // 5 Thaars x 20 = same 100, different method
  });
  test('formatting differences and expense order do not invalidate', () => {
    const a = withExpenses();
    a.expenses.push({ id: 'e0', category: 'FOOD', amount: '50', allocation: 'NONE', paidTo: 'x', paidBy: 'y' });
    const b = structuredClone(a);
    b.expenses.reverse();
    b.ratePerKg = '50.0';
    b.slots[0].thaars.reverse();
    expect(isSettlementStale(calculateSettlement(b), calculateSettlement(a))).toBe(false);
  });
});
