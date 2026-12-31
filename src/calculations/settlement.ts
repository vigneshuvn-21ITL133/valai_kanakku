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

const COMPARED_KEYS = [
  'thaarCount',
  'slotCount',
  'grossKg',
  'deductionKg',
  'netKg',
  'ratePerKg',
  'bananaValue',
  'brokerCommission',
  'inchargeCommission',
  'farmerExpenses',
  'brokerExpenses',
  'inchargeExpenses',
  'separateExpenses',
  'farmerCredits',
  'finalAmount',
] as const;

/**
 * True when live data no longer matches a stored settlement, i.e. the weighing,
 * rate, commission or expenses changed after the settlement was generated.
 */
/** Net weight below zero (deductions above gross) can never be settled. Zero is allowed. */
export const isNetWeightAllowed = (snapshot: Pick<SettlementSnapshot, 'netKg'>): boolean =>
  !D(snapshot.netKg).isNegative();

export function isSettlementStale(live: SettlementSnapshot, stored: SettlementSnapshot): boolean {
  return COMPARED_KEYS.some((key) => String(live[key]) !== String(stored[key]));
}
