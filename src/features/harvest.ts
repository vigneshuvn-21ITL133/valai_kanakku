import { validateCommission } from '@/calculations/commission';
import { D, kg, parseDecimal } from '@/calculations/decimal';
import {
  THAARS_PER_SLOT,
  isValidCompletedSlot,
  nextSlotStart,
  validateWeightText,
} from '@/calculations/weighing';
import { activityLogger } from '@/services/logger/activityLogger';
import { removed, upserted } from '@/stores/dataStore';
import type {
  Commission,
  CommissionConfig,
  DailyRate,
  DeductionSnapshot,
  HarvestSession,
  Slot,
  ThaarEntry,
} from '@/types';
import { AppError } from '@/utils/errors';
import { isValidDate } from '@/utils/dates';
import { nextHarvestCode } from '@/utils/codes';
import { newId, nowISO } from '@/utils/id';
import { commit, getData, optionalText, requireActor, requireText } from './context';
import {
  activeRateFor,
  byId,
  commissionsOf,
  isHarvestLocked,
  slotsOf,
  thaarsOfHarvest,
  thaarsOfSlot,
} from './queries';

/* ------------------------------------------------------------- helpers */

function loadHarvest(harvestId: string): HarvestSession {
  const harvest = byId(getData().harvests, harvestId);
  if (!harvest) throw new AppError('err.notFound');
  return harvest;
}

function assertUnlocked(harvestId: string): void {
  if (isHarvestLocked(getData(), harvestId)) throw new AppError('err.harvestLocked');
}

function loadSlot(slotId: string): { slot: Slot; harvest: HarvestSession } {
  const slot = byId(getData().slots, slotId);
  if (!slot) throw new AppError('err.notFound');
  return { slot, harvest: loadHarvest(slot.harvestId) };
}

function checkCommission(cfg: CommissionConfig): CommissionConfig {
  const error = validateCommission(cfg.method, cfg.value);
  if (error) throw new AppError(error);
  return { method: cfg.method, value: parseDecimal(cfg.value)! };
}

function checkRate(text: string): string {
  const rate = parseDecimal(text, { maxDecimals: 2 });
  if (rate === null || !D(rate).gt(0)) throw new AppError('err.rateInvalid');
  return rate;
}

function checkKgPerThaar(text: string): string {
  const v = parseDecimal(text, { maxDecimals: 3 });
  if (v === null) throw new AppError('err.weightInvalid');
  return v;
}

const describeCommission = (c: { method: string; value: string }) => `${c.method} ${c.value}`;

/* -------------------------------------------------------------- harvest */

export interface HarvestInput {
  farmId: string;
  date: string;
  varietyId: string;
  brokerId: string;
  inchargeId: string;
  cuttingTeam?: string;
  notes?: string;
  ratePerKg: string;
  kgPerThaar: string;
  deductionRuleId?: string;
  brokerCommission: CommissionConfig;
  inchargeCommission: CommissionConfig;
}

export async function createHarvest(input: HarvestInput): Promise<HarvestSession> {
  const actor = requireActor('createHarvest');
  const data = getData();

  const farm = byId(data.farms, input.farmId);
  const variety = byId(data.varieties, input.varietyId);
  const broker = byId(data.brokers, input.brokerId);
  const incharge = byId(data.incharges, input.inchargeId);
  if (!farm || !variety || !broker || !incharge) throw new AppError('err.selectAll');
  if (!variety.active) throw new AppError('err.varietyDisabled');
  if (!isValidDate(input.date)) throw new AppError('err.dateInvalid');

  const rate = checkRate(input.ratePerKg);
  const kgPerThaar = checkKgPerThaar(input.kgPerThaar);
  const brokerCommission = checkCommission(input.brokerCommission);
  const inchargeCommission = checkCommission(input.inchargeCommission);

  const rule = byId(data.deductionRules, input.deductionRuleId);
  const deduction: DeductionSnapshot = {
    ruleId: rule?.id,
    name: rule?.name ?? 'Custom',
    kgPerThaar,
  };

  const createdAt = nowISO();
  const year = Number(input.date.slice(0, 4));
  const harvest: HarvestSession = {
    id: newId(),
    code: nextHarvestCode(
      year,
      data.harvests.map((h) => h.code),
    ),
    farmId: farm.id,
    date: input.date,
    varietyId: variety.id,
    brokerId: broker.id,
    inchargeId: incharge.id,
    cuttingTeam: optionalText(input.cuttingTeam),
    notes: optionalText(input.notes),
    ratePerKg: rate,
    deduction,
    manualAdjustmentKg: '0',
    status: 'OPEN',
    createdBy: actor.id,
    createdAt,
  };

  const commissions: Commission[] = [
    { id: newId(), harvestId: harvest.id, party: 'BROKER', ...brokerCommission, status: 'PENDING', createdAt },
    { id: newId(), harvestId: harvest.id, party: 'INCHARGE', ...inchargeCommission, status: 'PENDING', createdAt },
  ];

  // Keep the rate history up to date when this harvest used a new rate.
  const currentRate = activeRateFor(data, variety.id, input.date);
  const dailyRates: DailyRate[] =
    currentRate && D(currentRate.ratePerKg).eq(rate)
      ? data.dailyRates
      : [
          ...data.dailyRates,
          { id: newId(), varietyId: variety.id, date: input.date, ratePerKg: rate, createdAt },
        ];

  await commit({
    harvests: [...data.harvests, harvest],
    commissions: [...data.commissions, ...commissions],
    dailyRates,
  });
  await activityLogger.log({
    action: 'HARVEST_STARTED',
    module: 'HARVEST',
    description: `Harvest session ${harvest.code} started for ${farm.name}`,
    newValue: `${variety.nameEn} @ ₹${rate}/KG, ${kgPerThaar} KG per Thaar`,
    entityId: harvest.id,
  });
  return harvest;
}

export interface HarvestTermsPatch {
  ratePerKg?: string;
  kgPerThaar?: string;
  deductionRuleId?: string;
  brokerCommission?: CommissionConfig;
  inchargeCommission?: CommissionConfig;
  cuttingTeam?: string;
  notes?: string;
  manualAdjustmentKg?: string;
  manualAdjustmentReason?: string;
}

/** Edit rate, deduction, commissions or notes. Locked once a settlement is approved. */
export async function updateHarvestTerms(
  harvestId: string,
  patch: HarvestTermsPatch,
): Promise<HarvestSession> {
  requireActor('editHarvestTerms');
  const data = getData();
  const harvest = loadHarvest(harvestId);
  assertUnlocked(harvestId);

  const logs: Parameters<typeof activityLogger.log>[0][] = [];
  let next: HarvestSession = {
    ...harvest,
    cuttingTeam: patch.cuttingTeam !== undefined ? optionalText(patch.cuttingTeam) : harvest.cuttingTeam,
    notes: patch.notes !== undefined ? optionalText(patch.notes) : harvest.notes,
  };

  if (patch.ratePerKg !== undefined) {
    const rate = checkRate(patch.ratePerKg);
    if (!D(rate).eq(harvest.ratePerKg)) {
      next = { ...next, ratePerKg: rate };
      logs.push({
        action: 'RATE_UPDATED',
        module: 'RATE',
        description: `Rate changed for ${harvest.code}`,
        oldValue: `₹${harvest.ratePerKg}/KG`,
        newValue: `₹${rate}/KG`,
        entityId: harvest.id,
      });
    }
  }

  if (patch.kgPerThaar !== undefined) {
    const v = checkKgPerThaar(patch.kgPerThaar);
    const rule = byId(data.deductionRules, patch.deductionRuleId);
    if (!D(v).eq(harvest.deduction.kgPerThaar) || rule?.id !== harvest.deduction.ruleId) {
      next = { ...next, deduction: { ruleId: rule?.id, name: rule?.name ?? 'Custom', kgPerThaar: v } };
      logs.push({
        action: 'DEDUCTION_CHANGED',
        module: 'DEDUCTION',
        description: `Deduction changed for ${harvest.code}`,
        oldValue: `${harvest.deduction.kgPerThaar} KG per Thaar`,
        newValue: `${v} KG per Thaar`,
        entityId: harvest.id,
      });
    }
  }

  if (patch.manualAdjustmentKg !== undefined) {
    const v = parseDecimal(patch.manualAdjustmentKg, { allowNegative: true, maxDecimals: 3 });
    if (v === null) throw new AppError('err.weightInvalid');
    if (!D(v).eq(harvest.manualAdjustmentKg)) {
      requireActor('manualAdjust');
      const reason = requireText(patch.manualAdjustmentReason, 'err.reasonRequired');
      next = { ...next, manualAdjustmentKg: v, manualAdjustmentReason: reason };
      logs.push({
        action: 'MANUAL_ADJUSTMENT',
        module: 'DEDUCTION',
        description: `Manual adjustment for ${harvest.code}: ${reason}`,
        oldValue: `${kg(harvest.manualAdjustmentKg)} KG`,
        newValue: `${kg(v)} KG`,
        entityId: harvest.id,
      });
    }
  }

  let commissions = data.commissions;
  const existing = commissionsOf(data, harvestId);
  const applyCommission = (
    party: 'BROKER' | 'INCHARGE',
    cfg: CommissionConfig | undefined,
    current: Commission | undefined,
  ) => {
    if (!cfg) return;
    const clean = checkCommission(cfg);
    if (current && current.method === clean.method && D(current.value).eq(clean.value)) return;
    const row: Commission = current
      ? { ...current, ...clean }
      : { id: newId(), harvestId, party, ...clean, status: 'PENDING', createdAt: nowISO() };
    commissions = upserted(commissions, row);
    logs.push({
      action: 'COMMISSION_CHANGED',
      module: 'COMMISSION',
      description: `${party === 'BROKER' ? 'Broker' : 'Incharge'} commission changed for ${harvest.code}`,
      oldValue: current ? describeCommission(current) : undefined,
      newValue: describeCommission(clean),
      entityId: row.id,
    });
  };
  applyCommission('BROKER', patch.brokerCommission, existing.broker);
  applyCommission('INCHARGE', patch.inchargeCommission, existing.incharge);

  await commit({ harvests: upserted(data.harvests, next), commissions });
  for (const entry of logs) await activityLogger.log(entry);
  return next;
}

/* ---------------------------------------------------------------- slots */

export async function addSlot(harvestId: string): Promise<Slot> {
  requireActor('weigh');
  const data = getData();
  const harvest = loadHarvest(harvestId);
  assertUnlocked(harvestId);
  if (harvest.status !== 'OPEN') throw new AppError('err.harvestClosed');

  const existing = slotsOf(data, harvestId);
  if (existing.some((s) => s.status === 'OPEN')) throw new AppError('err.openSlotExists');

  const slot: Slot = {
    id: newId(),
    harvestId,
    slotNo: existing.reduce((max, s) => Math.max(max, s.slotNo), 0) + 1,
    firstThaarNo: nextSlotStart(thaarsOfHarvest(data, harvestId)),
    status: 'OPEN',
    createdAt: nowISO(),
  };
  await commit({ slots: [...data.slots, slot] });
  await activityLogger.log({
    action: 'SLOT_CREATED',
    module: 'WEIGHING',
    description: `Slot ${slot.slotNo} created for ${harvest.code}`,
    entityId: slot.id,
  });
  return slot;
}

/** Add the next Thaar weight. The Thaar number is generated; the 5th Thaar completes the slot. */
export async function addThaar(slotId: string, weightText: string): Promise<ThaarEntry> {
  const actor = requireActor('weigh');
  const data = getData();
  const { slot, harvest } = loadSlot(slotId);
  assertUnlocked(harvest.id);
  if (harvest.status !== 'OPEN') throw new AppError('err.harvestClosed');
  if (slot.status !== 'OPEN') throw new AppError('err.slotNotOpen');

  const weight = validateWeightText(weightText);
  if (!weight.ok) throw new AppError(weight.error);

  const entries = thaarsOfSlot(data, slotId);
  if (entries.length >= THAARS_PER_SLOT) throw new AppError('err.slotFull');

  const thaarNo = slot.firstThaarNo + entries.length;
  // Thaar numbers are unique within a harvest session.
  if (data.thaars.some((t) => t.harvestId === harvest.id && t.thaarNo === thaarNo)) {
    throw new AppError('err.thaarDuplicate');
  }

  const at = nowISO();
  const entry: ThaarEntry = {
    id: newId(),
    harvestId: harvest.id,
    slotId,
    thaarNo,
    weightKg: weight.value,
    operatorId: actor.id,
    enteredAt: at,
    updatedAt: at,
  };

  const completes = entries.length + 1 === THAARS_PER_SLOT;
  const nextSlot: Slot = completes ? { ...slot, status: 'COMPLETED', completedAt: at } : slot;
  await commit({
    thaars: [...data.thaars, entry],
    ...(completes ? { slots: upserted(data.slots, nextSlot) } : {}),
  });
  await activityLogger.log({
    action: 'THAAR_ADDED',
    module: 'WEIGHING',
    description: `Thaar ${thaarNo} added to Slot ${slot.slotNo} of ${harvest.code}`,
    newValue: `${kg(weight.value)} KG`,
    entityId: entry.id,
  });
  if (completes) {
    await activityLogger.log({
      action: 'SLOT_COMPLETED',
      module: 'WEIGHING',
      description: `Slot ${slot.slotNo} of ${harvest.code} completed`,
      entityId: slot.id,
    });
  }
  return entry;
}

export async function updateThaar(entryId: string, weightText: string): Promise<ThaarEntry> {
  requireActor('weigh');
  const data = getData();
  const entry = byId(data.thaars, entryId);
  if (!entry) throw new AppError('err.notFound');
  assertUnlocked(entry.harvestId);

  const weight = validateWeightText(weightText);
  if (!weight.ok) throw new AppError(weight.error);
  if (D(weight.value).eq(entry.weightKg)) return entry;

  const next: ThaarEntry = { ...entry, weightKg: weight.value, updatedAt: nowISO() };
  await commit({ thaars: upserted(data.thaars, next) });
  await activityLogger.log({
    action: 'WEIGHT_UPDATED',
    module: 'WEIGHING',
    description: `Thaar ${entry.thaarNo} weight updated`,
    oldValue: `${kg(entry.weightKg)} KG`,
    newValue: `${kg(weight.value)} KG`,
    entityId: entry.id,
  });
  return next;
}

/** Remove the most recent Thaar of an OPEN slot (typing mistake). */
export async function deleteLastThaar(slotId: string): Promise<void> {
  requireActor('weigh');
  const data = getData();
  const { slot, harvest } = loadSlot(slotId);
  assertUnlocked(harvest.id);
  if (slot.status !== 'OPEN') throw new AppError('err.slotNotOpen');
  const entries = thaarsOfSlot(data, slotId);
  const last = entries[entries.length - 1];
  if (!last) throw new AppError('err.notFound');
  await commit({ thaars: removed(data.thaars, last.id) });
  await activityLogger.log({
    action: 'THAAR_REMOVED',
    module: 'WEIGHING',
    description: `Thaar ${last.thaarNo} removed from Slot ${slot.slotNo} of ${harvest.code}`,
    oldValue: `${kg(last.weightKg)} KG`,
    entityId: last.id,
  });
}

/** Close a slot that will not reach five Thaars. A reason is mandatory. */
export async function closeSlotIncomplete(slotId: string, reason: string): Promise<Slot> {
  requireActor('weigh');
  const data = getData();
  const { slot, harvest } = loadSlot(slotId);
  assertUnlocked(harvest.id);
  if (slot.status !== 'OPEN') throw new AppError('err.slotNotOpen');
  const text = requireText(reason, 'err.reasonRequired');
  const count = thaarsOfSlot(data, slotId).length;
  if (count === 0) throw new AppError('err.slotEmpty');
  if (count >= THAARS_PER_SLOT) throw new AppError('err.slotFull');

  const next: Slot = { ...slot, status: 'CLOSED_INCOMPLETE', closeReason: text, completedAt: nowISO() };
  await commit({ slots: upserted(data.slots, next) });
  await activityLogger.log({
    action: 'SLOT_CLOSED_INCOMPLETE',
    module: 'WEIGHING',
    description: `Slot ${slot.slotNo} of ${harvest.code} closed with ${count} Thaars: ${text}`,
    entityId: slot.id,
  });
  return next;
}

/** Complete a reopened slot once it holds exactly five valid Thaars again. */
export async function completeSlot(slotId: string): Promise<Slot> {
  requireActor('weigh');
  const data = getData();
  const { slot, harvest } = loadSlot(slotId);
  assertUnlocked(harvest.id);
  if (slot.status !== 'OPEN') throw new AppError('err.slotNotOpen');
  if (!isValidCompletedSlot(slot.firstThaarNo, thaarsOfSlot(data, slotId))) {
    throw new AppError('err.slotNeedsFive');
  }
  const next: Slot = { ...slot, status: 'COMPLETED', completedAt: nowISO() };
  await commit({ slots: upserted(data.slots, next) });
  await activityLogger.log({
    action: 'SLOT_COMPLETED',
    module: 'WEIGHING',
    description: `Slot ${slot.slotNo} of ${harvest.code} completed`,
    entityId: slot.id,
  });
  return next;
}

/** An authorised user reopens the last slot so it can be corrected or extended. */
export async function reopenSlot(slotId: string): Promise<Slot> {
  requireActor('reopenSlot');
  const data = getData();
  const { slot, harvest } = loadSlot(slotId);
  assertUnlocked(harvest.id);
  if (harvest.status !== 'OPEN') throw new AppError('err.harvestClosed');
  if (slot.status === 'OPEN') throw new AppError('err.slotNotClosed');
  const all = slotsOf(data, harvest.id);
  if (all.some((s) => s.status === 'OPEN')) throw new AppError('err.openSlotExists');
  if (all[all.length - 1]?.id !== slot.id) throw new AppError('err.onlyLastSlot');

  const next: Slot = { ...slot, status: 'OPEN', closeReason: undefined, completedAt: undefined };
  await commit({ slots: upserted(data.slots, next) });
  await activityLogger.log({
    action: 'SLOT_REOPENED',
    module: 'WEIGHING',
    description: `Slot ${slot.slotNo} of ${harvest.code} reopened`,
    entityId: slot.id,
  });
  return next;
}

export async function deleteEmptySlot(slotId: string): Promise<void> {
  requireActor('weigh');
  const data = getData();
  const { slot, harvest } = loadSlot(slotId);
  assertUnlocked(harvest.id);
  if (thaarsOfSlot(data, slotId).length > 0) throw new AppError('err.slotNotEmpty');
  await commit({ slots: removed(data.slots, slotId) });
  await activityLogger.log({
    action: 'SLOT_REMOVED',
    module: 'WEIGHING',
    description: `Empty slot ${slot.slotNo} of ${harvest.code} removed`,
    entityId: slot.id,
  });
}

/* ----------------------------------------------------- finishing weighing */

/** Mark weighing finished. Open slots that hold Thaars must be completed or closed first. */
export async function completeHarvest(harvestId: string): Promise<HarvestSession> {
  requireActor('closeHarvest');
  const data = getData();
  const harvest = loadHarvest(harvestId);
  assertUnlocked(harvestId);
  if (harvest.status !== 'OPEN') return harvest;

  const slots = slotsOf(data, harvestId);
  const hasOpenWithThaars = slots.some(
    (s) => s.status === 'OPEN' && thaarsOfSlot(data, s.id).length > 0,
  );
  if (hasOpenWithThaars) throw new AppError('err.openSlotHasThaars');
  if (thaarsOfHarvest(data, harvestId).length === 0) throw new AppError('err.noThaars');

  const emptyOpenIds = new Set(
    slots.filter((s) => s.status === 'OPEN' && thaarsOfSlot(data, s.id).length === 0).map((s) => s.id),
  );
  const next: HarvestSession = { ...harvest, status: 'COMPLETED' };
  await commit({
    harvests: upserted(data.harvests, next),
    slots: data.slots.filter((s) => !emptyOpenIds.has(s.id)),
  });
  await activityLogger.log({
    action: 'HARVEST_COMPLETED',
    module: 'HARVEST',
    description: `Harvest ${harvest.code} weighing completed`,
    entityId: harvest.id,
  });
  return next;
}

export async function reopenHarvest(harvestId: string): Promise<HarvestSession> {
  requireActor('closeHarvest');
  const data = getData();
  const harvest = loadHarvest(harvestId);
  assertUnlocked(harvestId);
  if (harvest.status !== 'COMPLETED') throw new AppError('err.notFound');
  const next: HarvestSession = { ...harvest, status: 'OPEN' };
  await commit({ harvests: upserted(data.harvests, next) });
  await activityLogger.log({
    action: 'HARVEST_REOPENED',
    module: 'HARVEST',
    description: `Harvest ${harvest.code} reopened for more weighing`,
    entityId: harvest.id,
  });
  return next;
}
