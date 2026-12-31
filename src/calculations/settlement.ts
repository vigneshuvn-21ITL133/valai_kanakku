import type {
  CommissionConfig,
  ExpenseAllocation,
  ExpenseCategory,
  SettlementExpenseLine,
  SettlementSlotLine,
  SettlementSnapshot,
} from '@/types';
import { calcCommission } from './commission';
import { D, money, sum } from './decimal';
import { allocateExpenses } from './expenses';

export interface SettlementInput {
  slots: { slotNo: number; thaars: { thaarNo: number; weightKg: string }[] }[];
  kgPerThaar: string;
  /** Extra deduction in KG applied to the whole harvest (can be negative). */
  manualAdjustmentKg: string;
  ratePerKg: string;
  brokerCommission: CommissionConfig;
  inchargeCommission: CommissionConfig;
  expenses: {
    id: string;
    category: ExpenseCategory;
    amount: string;
    allocation: ExpenseAllocation;
    paidTo: string;
    paidBy: string;
    slotNo?: number;
  }[];
  farmerCredits: string;
}

/**
 * Pure settlement engine.
 *
 *   Gross  = Σ Thaar weights
 *   Deduct = Σ (kgPerThaar × Thaars in slot) + manual adjustment
 *   Net    = Gross − Deduct
 *   Value  = Net × Rate
 *   Farmer = Value − broker commission − incharge commission
 *            − farmer-allocated expenses + farmer credits
 */
export function calculateSettlement(input: SettlementInput): SettlementSnapshot {
  const warnings: string[] = [];

  const slots: SettlementSlotLine[] = [...input.slots]
    .sort((a, b) => a.slotNo - b.slotNo)
    .map((slot) => {
      const thaars = [...slot.thaars].sort((a, b) => a.thaarNo - b.thaarNo);
      const gross = sum(thaars.map((t) => t.weightKg));
      const deduction = D(input.kgPerThaar).times(thaars.length);
      return {
        slotNo: slot.slotNo,
        thaars,
        thaarCount: thaars.length,
        grossKg: gross.toFixed(),
        deductionKg: deduction.toFixed(),
        netKg: gross.minus(deduction).toFixed(),
      };
    });

  const thaarCount = slots.reduce((n, s) => n + s.thaarCount, 0);
  const gross = sum(slots.map((s) => s.grossKg));
  const slotDeduction = sum(slots.map((s) => s.deductionKg));
  const manual = D(input.manualAdjustmentKg);
  const deduction = slotDeduction.plus(manual);
  const net = gross.minus(deduction);
  if (net.isNegative()) warnings.push('warn.negativeNet');

  const bananaValue = money(net.times(input.ratePerKg));

  const base = { netKg: net, thaarCount, bananaValue };
  const brokerCommission = calcCommission(input.brokerCommission, base);
  const inchargeCommission = calcCommission(input.inchargeCommission, base);

  const alloc = allocateExpenses(input.expenses);
  if (alloc.duplicateIds.length > 0) warnings.push('warn.duplicateExpense');

  const seen = new Set<string>();
  const expenses: SettlementExpenseLine[] = [];
  for (const e of input.expenses) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    expenses.push({
      id: e.id,
      category: e.category,
      amount: money(e.amount),
      allocation: e.allocation,
      paidTo: e.paidTo,
      paidBy: e.paidBy,
      slotNo: e.slotNo,
    });
  }

  const farmerExpenses = money(alloc.farmer);
  const brokerExpenses = money(alloc.broker);
  const inchargeExpenses = money(alloc.incharge);
  const farmerCredits = money(input.farmerCredits);

  const final = D(bananaValue)
    .minus(brokerCommission)
    .minus(inchargeCommission)
    .minus(farmerExpenses)
    .plus(farmerCredits);

  const brokerNet = D(brokerCommission).minus(brokerExpenses);
  const inchargeNet = D(inchargeCommission).minus(inchargeExpenses);
  if (final.isNegative()) warnings.push('warn.negativeFinal');
  if (brokerNet.isNegative() || inchargeNet.isNegative()) {
    warnings.push('warn.commissionNegative');
  }

  return {
    slotCount: slots.length,
    thaarCount,
    slots,
    grossKg: gross.toFixed(),
    slotDeductionKg: slotDeduction.toFixed(),
    manualAdjustmentKg: manual.toFixed(),
    deductionKg: deduction.toFixed(),
    netKg: net.toFixed(),
    ratePerKg: D(input.ratePerKg).toFixed(),
    kgPerThaar: D(input.kgPerThaar).toFixed(),
    bananaValue,
    brokerCommissionConfig: input.brokerCommission,
    inchargeCommissionConfig: input.inchargeCommission,
    brokerCommission,
    inchargeCommission,
    expenses,
    expenseTotal: money(alloc.total),
    farmerExpenses,
    brokerExpenses,
    inchargeExpenses,
    separateExpenses: money(alloc.separate),
    brokerNetCommission: money(brokerNet),
    inchargeNetCommission: money(inchargeNet),
    farmerCredits,
    finalAmount: money(final),
    warnings,
  };
}

const dec = (v: string | number | undefined): string => D(v ?? 0).toFixed();

/**
 * Canonical, deterministic description of everything that affects a settlement:
 * every Thaar weight (by slot and number), deduction and adjustment, rate, both commission
 * configurations, every expense line (category, amount, allocation, slot, paid to/by) and credits,
 * plus the computed results. Decimals are normalised ("50" equals "50.0"); expenses are ordered
 * by id and slots/Thaars by number. Warnings and free-text notes are not part of it.
 */
export function settlementFingerprint(s: SettlementSnapshot): string {
  const canonical = {
    v: 1,
    slots: [...s.slots]
      .sort((a, b) => a.slotNo - b.slotNo)
      .map((slot) => ({
        slotNo: slot.slotNo,
        thaars: [...slot.thaars]
          .sort((a, b) => a.thaarNo - b.thaarNo)
          .map((t) => [t.thaarNo, dec(t.weightKg)]),
      })),
    kgPerThaar: dec(s.kgPerThaar),
    manualAdjustmentKg: dec(s.manualAdjustmentKg),
    ratePerKg: dec(s.ratePerKg),
    brokerCommissionConfig: [s.brokerCommissionConfig.method, dec(s.brokerCommissionConfig.value)],
    inchargeCommissionConfig: [s.inchargeCommissionConfig.method, dec(s.inchargeCommissionConfig.value)],
    expenses: [...s.expenses]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((e) => [e.id, e.category, dec(e.amount), e.allocation, e.slotNo ?? null, e.paidTo, e.paidBy]),
    farmerCredits: dec(s.farmerCredits),
    results: [
      s.slotCount,
      s.thaarCount,
      dec(s.grossKg),
      dec(s.deductionKg),
      dec(s.netKg),
      dec(s.bananaValue),
      dec(s.brokerCommission),
      dec(s.inchargeCommission),
      dec(s.farmerExpenses),
      dec(s.brokerExpenses),
      dec(s.inchargeExpenses),
      dec(s.separateExpenses),
      dec(s.finalAmount),
    ],
  };
  return JSON.stringify(canonical);
}

/**
 * True when live data no longer matches a stored settlement: any weighing, deduction, rate,
 * commission, expense or credit input changed, even when the totals happen to stay the same.
 */
export function isSettlementStale(live: SettlementSnapshot, stored: SettlementSnapshot): boolean {
  return settlementFingerprint(live) !== settlementFingerprint(stored);
}
