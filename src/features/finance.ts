import { D, money, parseDecimal } from '@/calculations/decimal';
import { calculateSettlement, isNetWeightAllowed, isSettlementStale } from '@/calculations/settlement';
import { paymentSummary } from '@/calculations/payment';
import { activityLogger } from '@/services/logger/activityLogger';
import { removed, upserted } from '@/stores/dataStore';
import type {
  Commission,
  ConfirmDecision,
  Confirmation,
  ConfirmParty,
  Expense,
  ExpenseAllocation,
  ExpenseCategory,
  Payment,
  PaymentMode,
  PayStatus,
  Settlement,
} from '@/types';
import { AppError } from '@/utils/errors';
import { isValidDate } from '@/utils/dates';
import { newId, nowISO } from '@/utils/id';
import { confirmPartyForRole } from '@/utils/permissions';
import { commit, getData, optionalText, requireActor, requireText } from './context';
import {
  activeSettlement,
  buildParties,
  buildSettlementInput,
  byId,
  confirmationsOf,
  isHarvestLocked,
  liveSnapshot,
  paymentsOf,
  slotsOf,
  thaarsOfHarvest,
  thaarsOfSlot,
} from './queries';

/* ------------------------------------------------------------- expenses */

export interface ExpenseInput {
  id?: string;
  harvestId: string;
  slotId?: string;
  category: ExpenseCategory;
  amount: string;
  paidTo: string;
  paidBy: string;
  allocation: ExpenseAllocation;
  notes?: string;
}

function assertHarvestEditable(harvestId: string): void {
  if (!byId(getData().harvests, harvestId)) throw new AppError('err.notFound');
  if (isHarvestLocked(getData(), harvestId)) throw new AppError('err.harvestLocked');
}

export async function saveExpense(input: ExpenseInput): Promise<Expense> {
  requireActor('manageExpenses');
  const data = getData();
  assertHarvestEditable(input.harvestId);

  const existing = byId(data.expenses, input.id);
  if (existing && existing.harvestId !== input.harvestId) throw new AppError('err.notFound');
  const amount = parseDecimal(input.amount, { maxDecimals: 2 });
  if (amount === null || !D(amount).gt(0)) throw new AppError('err.amountInvalid');
  if (input.slotId && byId(data.slots, input.slotId)?.harvestId !== input.harvestId) {
    throw new AppError('err.notFound');
  }

  const expense: Expense = {
    id: existing?.id ?? newId(),
    harvestId: input.harvestId,
    slotId: input.slotId || undefined,
    category: input.category,
    amount,
    paidTo: requireText(input.paidTo, 'err.paidToRequired'),
    paidBy: requireText(input.paidBy, 'err.paidByRequired'),
    allocation: input.allocation,
    notes: optionalText(input.notes),
    at: existing?.at ?? nowISO(),
  };
  await commit({ expenses: upserted(data.expenses, expense) });
  await activityLogger.log({
    action: existing ? 'EXPENSE_UPDATED' : 'EXPENSE_ADDED',
    module: 'EXPENSE',
    description: `${existing ? 'Updated' : 'Added'} ${expense.category} expense for ${byId(data.harvests, input.harvestId)?.code}`,
    oldValue: existing ? `₹${existing.amount} / ${existing.allocation}` : undefined,
    newValue: `₹${expense.amount} / ${expense.allocation}`,
    entityId: expense.id,
  });
  return expense;
}

export async function deleteExpense(expenseId: string): Promise<void> {
  requireActor('manageExpenses');
  const data = getData();
  const expense = byId(data.expenses, expenseId);
  if (!expense) throw new AppError('err.notFound');
  assertHarvestEditable(expense.harvestId);
  await commit({ expenses: removed(data.expenses, expenseId) });
  await activityLogger.log({
    action: 'EXPENSE_REMOVED',
    module: 'EXPENSE',
    description: `Removed ${expense.category} expense`,
    oldValue: `₹${expense.amount} / ${expense.allocation}`,
    entityId: expense.id,
  });
}

/* ----------------------------------------------------------- settlements */

/**
 * Generate (or revise) the farmer settlement from the current weighing, rate,
 * commissions and expenses. A pending or disputed settlement is superseded by
 * the new revision but kept in history. Approved settlements are never touched.
 */
export async function generateSettlement(
  harvestId: string,
  farmerCreditsText = '0',
): Promise<Settlement> {
  const actor = requireActor('generateSettlement');
  const data = getData();
  const harvest = byId(data.harvests, harvestId);
  if (!harvest) throw new AppError('err.notFound');
  if (isHarvestLocked(data, harvestId)) throw new AppError('err.harvestLocked');

  const slots = slotsOf(data, harvestId);
  if (slots.some((s) => s.status === 'OPEN' && thaarsOfSlot(data, s.id).length > 0)) {
    throw new AppError('err.openSlotHasThaars');
  }
  if (thaarsOfHarvest(data, harvestId).length === 0) throw new AppError('err.noThaars');

  const credits = parseDecimal(farmerCreditsText || '0', { maxDecimals: 2 });
  if (credits === null) throw new AppError('err.amountInvalid');

  const snapshot = calculateSettlement(buildSettlementInput(data, harvest, credits));
  if (!isNetWeightAllowed(snapshot)) throw new AppError('err.negativeNetWeight');
  const previous = activeSettlement(data, harvestId);
  const revision = data.settlements
    .filter((s) => s.harvestId === harvestId)
    .reduce((max, s) => Math.max(max, s.revision), 0) + 1;

  const at = nowISO();
  const settlement: Settlement = {
    id: newId(),
    harvestId,
    revision,
    status: 'PENDING',
    snapshot,
    parties: buildParties(data, harvest),
    createdBy: actor.id,
    createdAt: at,
  };

  const settlements = previous
    ? upserted(data.settlements, { ...previous, status: 'SUPERSEDED' as const, supersededAt: at })
    : data.settlements;

  // Weighing is finished once a settlement exists; empty open slots are dropped.
  const emptyOpen = new Set(
    slots.filter((s) => s.status === 'OPEN' && thaarsOfSlot(data, s.id).length === 0).map((s) => s.id),
  );
  await commit({
    settlements: [...settlements, settlement],
    harvests:
      harvest.status === 'OPEN'
        ? upserted(data.harvests, { ...harvest, status: 'COMPLETED' as const })
        : data.harvests,
    slots: emptyOpen.size > 0 ? data.slots.filter((s) => !emptyOpen.has(s.id)) : data.slots,
  });
  await activityLogger.log({
    action: 'SETTLEMENT_GENERATED',
    module: 'SETTLEMENT',
    description: `Settlement revision ${revision} generated for ${harvest.code}`,
    oldValue: previous ? `₹${previous.snapshot.finalAmount}` : undefined,
    newValue: `₹${snapshot.finalAmount}`,
    entityId: settlement.id,
  });
  return settlement;
}

/* --------------------------------------------------------- confirmations */

export const CONFIRM_PARTIES: ConfirmParty[] = ['OWNER', 'BROKER', 'INCHARGE'];

/**
 * The active profile confirms or disputes a settlement.
 * Confirming as owner / broker / incharge is decided by the profile's role.
 * Once all three confirm, the settlement is approved and locked.
 */
export async function confirmSettlement(
  settlementId: string,
  decision: ConfirmDecision,
  note?: string,
): Promise<Settlement> {
  const actor = requireActor();
  const data = getData();
  const settlement = byId(data.settlements, settlementId);
  if (!settlement) throw new AppError('err.notFound');
  if (settlement.status !== 'PENDING') throw new AppError('err.settlementNotPending');
  const harvest = byId(data.harvests, settlement.harvestId);
  if (!harvest) throw new AppError('err.notFound');

  const party = confirmPartyForRole(actor.role);
  if (!party) throw new AppError('err.cannotConfirm');
  // A profile linked to a specific broker / incharge may only confirm that harvest.
  if (actor.linkedId) {
    const expected = party === 'BROKER' ? harvest.brokerId : party === 'INCHARGE' ? harvest.inchargeId : undefined;
    if (expected && actor.linkedId !== expected) throw new AppError('err.notYourHarvest');
  }

  const prior = confirmationsOf(data, settlementId);
  if (prior.some((c) => c.party === party)) throw new AppError('err.alreadyConfirmed');

  if (decision === 'CONFIRMED') {
    if (!isNetWeightAllowed(settlement.snapshot)) throw new AppError('err.negativeNetWeight');
    if (isSettlementStale(liveSnapshot(data, harvest), settlement.snapshot)) {
      throw new AppError('err.settlementStale');
    }
  } else if ((note ?? '').trim() === '') {
    throw new AppError('err.reasonRequired');
  }

  const at = nowISO();
  const confirmation: Confirmation = {
    id: newId(),
    settlementId,
    harvestId: harvest.id,
    revision: settlement.revision,
    party,
    userId: actor.id,
    userName: actor.name,
    decision,
    note: optionalText(note),
    at,
  };

  let nextSettlement = settlement;
  let nextHarvest = harvest;
  if (decision === 'DISPUTED') {
    nextSettlement = { ...settlement, status: 'DISPUTED' };
  } else {
    const confirmed = new Set([...prior.filter((c) => c.decision === 'CONFIRMED').map((c) => c.party), party]);
    if (CONFIRM_PARTIES.every((p) => confirmed.has(p))) {
      nextSettlement = { ...settlement, status: 'APPROVED', approvedAt: at };
      nextHarvest = { ...harvest, status: 'SETTLED' };
    }
  }

  await commit({
    confirmations: [...data.confirmations, confirmation],
    ...(nextSettlement !== settlement ? { settlements: upserted(data.settlements, nextSettlement) } : {}),
    ...(nextHarvest !== harvest ? { harvests: upserted(data.harvests, nextHarvest) } : {}),
  });
  await activityLogger.log({
    action: decision === 'CONFIRMED' ? 'SETTLEMENT_CONFIRMED' : 'SETTLEMENT_DISPUTED',
    module: 'CONFIRMATION',
    description: `${party} ${decision.toLowerCase()} settlement ${harvest.code} rev ${settlement.revision}`,
    newValue: confirmation.note,
    entityId: confirmation.id,
  });
  if (nextSettlement.status === 'APPROVED') {
    await activityLogger.log({
      action: 'SETTLEMENT_APPROVED',
      module: 'SETTLEMENT',
      description: `Settlement ${harvest.code} rev ${settlement.revision} approved by all parties`,
      newValue: `₹${settlement.snapshot.finalAmount}`,
      entityId: settlement.id,
    });
  }
  return nextSettlement;
}

/* -------------------------------------------------------------- payments */

export interface PaymentInput {
  settlementId: string;
  amount: string;
  mode: PaymentMode;
  reference?: string;
  date: string;
  receivedBy: string;
  notes?: string;
}

export async function addPayment(input: PaymentInput): Promise<Payment> {
  requireActor('recordPayment');
  const data = getData();
  const settlement = byId(data.settlements, input.settlementId);
  if (!settlement) throw new AppError('err.notFound');
  if (settlement.status !== 'APPROVED') throw new AppError('err.notApproved');

  const amount = parseDecimal(input.amount, { maxDecimals: 2 });
  if (amount === null || !D(amount).gt(0)) throw new AppError('err.amountInvalid');
  if (!isValidDate(input.date)) throw new AppError('err.dateInvalid');

  const summary = paymentSummary(settlement.snapshot.finalAmount, paymentsOf(data, settlement.id));
  if (D(amount).gt(summary.balance)) throw new AppError('err.overpayment');

  const payment: Payment = {
    id: newId(),
    settlementId: settlement.id,
    harvestId: settlement.harvestId,
    amount: money(amount),
    mode: input.mode,
    reference: optionalText(input.reference),
    date: input.date,
    receivedBy: requireText(input.receivedBy, 'err.receivedByRequired'),
    notes: optionalText(input.notes),
    createdAt: nowISO(),
  };
  await commit({ payments: [...data.payments, payment] });
  await activityLogger.log({
    action: 'PAYMENT_RECORDED',
    module: 'PAYMENT',
    description: `Payment recorded for ${settlement.parties.harvestCode}`,
    newValue: `₹${payment.amount} via ${payment.mode}`,
    entityId: payment.id,
  });
  return payment;
}

/** Broker / incharge commission is marked paid after the settlement is approved. */
export async function setCommissionStatus(commissionId: string, status: PayStatus): Promise<Commission> {
  requireActor('recordPayment');
  const data = getData();
  const commission = byId(data.commissions, commissionId);
  if (!commission) throw new AppError('err.notFound');
  if (!isHarvestLocked(data, commission.harvestId)) throw new AppError('err.notApproved');
  const next: Commission = { ...commission, status };
  await commit({ commissions: upserted(data.commissions, next) });
  await activityLogger.log({
    action: 'COMMISSION_STATUS',
    module: 'COMMISSION',
    description: `${commission.party} commission marked ${status.toLowerCase()}`,
    oldValue: commission.status,
    newValue: status,
    entityId: commission.id,
  });
  return next;
}
