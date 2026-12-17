import { NO_COMMISSION } from '@/calculations/commission';
import { calculateSettlement, type SettlementInput } from '@/calculations/settlement';
import { paymentSummary, type PaymentSummary } from '@/calculations/payment';
import type {
  Commission,
  Confirmation,
  DailyRate,
  DataSnapshot,
  DeductionRule,
  Expense,
  HarvestSession,
  Payment,
  Settlement,
  SettlementParties,
  SettlementSnapshot,
  Slot,
  ThaarEntry,
  Variety,
  Language,
} from '@/types';

export const byId = <T extends { id: string }>(list: T[], id?: string): T | undefined =>
  id === undefined ? undefined : list.find((x) => x.id === id);

export const slotsOf = (data: DataSnapshot, harvestId: string): Slot[] =>
  data.slots.filter((s) => s.harvestId === harvestId).sort((a, b) => a.slotNo - b.slotNo);

export const thaarsOfSlot = (data: DataSnapshot, slotId: string): ThaarEntry[] =>
  data.thaars.filter((t) => t.slotId === slotId).sort((a, b) => a.thaarNo - b.thaarNo);

export const thaarsOfHarvest = (data: DataSnapshot, harvestId: string): ThaarEntry[] =>
  data.thaars.filter((t) => t.harvestId === harvestId).sort((a, b) => a.thaarNo - b.thaarNo);

export const expensesOf = (data: DataSnapshot, harvestId: string): Expense[] =>
  data.expenses.filter((e) => e.harvestId === harvestId).sort((a, b) => a.at.localeCompare(b.at));

export const settlementsOf = (data: DataSnapshot, harvestId: string): Settlement[] =>
  data.settlements.filter((s) => s.harvestId === harvestId).sort((a, b) => a.revision - b.revision);

/** The current (highest revision, not superseded) settlement of a harvest. */
export function activeSettlement(data: DataSnapshot, harvestId: string): Settlement | undefined {
  const list = settlementsOf(data, harvestId).filter((s) => s.status !== 'SUPERSEDED');
  return list[list.length - 1];
}

export const isHarvestLocked = (data: DataSnapshot, harvestId: string): boolean =>
  data.settlements.some((s) => s.harvestId === harvestId && s.status === 'APPROVED');

export const confirmationsOf = (data: DataSnapshot, settlementId: string): Confirmation[] =>
  data.confirmations.filter((c) => c.settlementId === settlementId).sort((a, b) => a.at.localeCompare(b.at));

export const paymentsOf = (data: DataSnapshot, settlementId: string): Payment[] =>
  data.payments.filter((p) => p.settlementId === settlementId).sort((a, b) => a.date.localeCompare(b.date));

export function commissionsOf(
  data: DataSnapshot,
  harvestId: string,
): { broker?: Commission; incharge?: Commission } {
  const list = data.commissions.filter((c) => c.harvestId === harvestId);
  return {
    broker: list.find((c) => c.party === 'BROKER'),
    incharge: list.find((c) => c.party === 'INCHARGE'),
  };
}

/** Latest rate recorded for a variety on or before a date (rate history is append-only). */
export function activeRateFor(
  data: DataSnapshot,
  varietyId: string,
  date: string,
): DailyRate | undefined {
  return data.dailyRates
    .filter((r) => r.varietyId === varietyId && r.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0];
}

export const defaultRuleForBroker = (
  data: DataSnapshot,
  brokerId: string,
): DeductionRule | undefined =>
  data.deductionRules.find((r) => r.brokerId === brokerId && r.active);

export const varietyName = (v: Variety | undefined, lang: Language): string =>
  v ? (lang === 'ta' && v.nameTa ? v.nameTa : v.nameEn) : '—';

/** Build the engine input from stored records. Slots with no Thaars are skipped. */
export function buildSettlementInput(
  data: DataSnapshot,
  harvest: HarvestSession,
  farmerCredits = '0',
): SettlementInput {
  const slots = slotsOf(data, harvest.id)
    .map((slot) => ({
      slotNo: slot.slotNo,
      thaars: thaarsOfSlot(data, slot.id).map((t) => ({ thaarNo: t.thaarNo, weightKg: t.weightKg })),
    }))
    .filter((s) => s.thaars.length > 0);
  const slotNoById = new Map(data.slots.map((s) => [s.id, s.slotNo]));
  const commissions = commissionsOf(data, harvest.id);
  return {
    slots,
    kgPerThaar: harvest.deduction.kgPerThaar,
    manualAdjustmentKg: harvest.manualAdjustmentKg,
    ratePerKg: harvest.ratePerKg,
    brokerCommission: commissions.broker
      ? { method: commissions.broker.method, value: commissions.broker.value }
      : NO_COMMISSION,
    inchargeCommission: commissions.incharge
      ? { method: commissions.incharge.method, value: commissions.incharge.value }
      : NO_COMMISSION,
    expenses: expensesOf(data, harvest.id).map((e) => ({
      id: e.id,
      category: e.category,
      amount: e.amount,
      allocation: e.allocation,
      paidTo: e.paidTo,
      paidBy: e.paidBy,
      slotNo: e.slotId ? slotNoById.get(e.slotId) : undefined,
    })),
    farmerCredits,
  };
}

/**
 * Calculation from the CURRENT data. Credits come from the active settlement so a
 * revision keeps them; compare with a stored snapshot to detect staleness.
 */
export function liveSnapshot(data: DataSnapshot, harvest: HarvestSession): SettlementSnapshot {
  const credits = activeSettlement(data, harvest.id)?.snapshot.farmerCredits ?? '0';
  return calculateSettlement(buildSettlementInput(data, harvest, credits));
}

export function buildParties(data: DataSnapshot, harvest: HarvestSession): SettlementParties {
  const farm = byId(data.farms, harvest.farmId);
  const variety = byId(data.varieties, harvest.varietyId);
  return {
    harvestCode: harvest.code,
    harvestDate: harvest.date,
    farmName: farm?.name ?? '',
    ownerName: farm?.ownerName ?? '',
    ownerPhone: farm?.phone,
    village: farm?.village,
    varietyEn: variety?.nameEn ?? '',
    varietyTa: variety?.nameTa,
    brokerName: byId(data.brokers, harvest.brokerId)?.name ?? '',
    inchargeName: byId(data.incharges, harvest.inchargeId)?.name ?? '',
  };
}

export function paymentSummaryFor(data: DataSnapshot, settlement: Settlement): PaymentSummary {
  return paymentSummary(settlement.snapshot.finalAmount, paymentsOf(data, settlement.id));
}
