import { validateCommission } from '@/calculations/commission';
import { D, parseDecimal } from '@/calculations/decimal';
import { activityLogger } from '@/services/logger/activityLogger';
import { upserted } from '@/stores/dataStore';
import { useSessionStore } from '@/stores/sessionStore';
import type {
  Broker,
  CommissionConfig,
  DailyRate,
  DeductionRule,
  Farm,
  Incharge,
  Role,
  User,
  Variety,
} from '@/types';
import { AppError } from '@/utils/errors';
import { isValidDate } from '@/utils/dates';
import { newId, nowISO } from '@/utils/id';
import { commit, getActor, getData, optionalText, requireActor, requireText } from './context';

function normaliseCommission(cfg: CommissionConfig | undefined): CommissionConfig | undefined {
  if (!cfg) return undefined;
  const error = validateCommission(cfg.method, cfg.value);
  if (error) throw new AppError(error);
  return { method: cfg.method, value: parseDecimal(cfg.value)! };
}

/* ---------------------------------------------------------------- users */

export interface UserInput {
  id?: string;
  name: string;
  phone?: string;
  role: Role;
  linkedId?: string;
  active?: boolean;
}

export async function saveUser(input: UserInput): Promise<User> {
  const data = getData();
  const isFirstProfile = data.users.length === 0;
  if (!isFirstProfile) requireActor('manageUsers');

  const name = requireText(input.name, 'err.nameRequired');
  const existing = data.users.find((u) => u.id === input.id);
  const user: User = {
    id: existing?.id ?? newId(),
    name,
    phone: optionalText(input.phone),
    // The very first profile bootstraps the app as the owner.
    role: isFirstProfile ? 'OWNER' : input.role,
    linkedId: input.role === 'BROKER' || input.role === 'INCHARGE' ? input.linkedId : undefined,
    active: input.active ?? existing?.active ?? true,
    createdAt: existing?.createdAt ?? nowISO(),
  };

  // Keep at least one active owner/admin so the app can always be managed.
  const others = data.users.filter((u) => u.id !== user.id);
  const hasManager = [...others, user].some(
    (u) => u.active && (u.role === 'OWNER' || u.role === 'ADMIN'),
  );
  if (!hasManager) throw new AppError('err.lastAdmin');
  if (existing && getActor()?.id === user.id && !user.active) {
    throw new AppError('err.cannotDeactivateSelf');
  }

  await commit({ users: upserted(data.users, user) });
  if (isFirstProfile) await useSessionStore.getState().update({ activeUserId: user.id });
  await activityLogger.log({
    action: existing ? 'USER_UPDATED' : 'USER_CREATED',
    module: 'USER',
    description: `${existing ? 'Updated' : 'Created'} profile ${user.name} (${user.role})`,
    oldValue: existing ? `${existing.name} / ${existing.role}` : undefined,
    newValue: `${user.name} / ${user.role}`,
    entityId: user.id,
  });
  return user;
}

export async function selectUser(userId: string): Promise<void> {
  const user = getData().users.find((u) => u.id === userId && u.active);
  if (!user) throw new AppError('err.notFound');
  await useSessionStore.getState().update({ activeUserId: user.id });
  await activityLogger.log({
    action: 'USER_SELECTED',
    module: 'USER',
    description: `Switched to profile ${user.name}`,
    entityId: user.id,
  });
}

/* ---------------------------------------------------------------- farms */

export interface FarmInput {
  id?: string;
  name: string;
  ownerName: string;
  phone?: string;
  village?: string;
  district?: string;
  location?: string;
}

export async function saveFarm(input: FarmInput): Promise<Farm> {
  requireActor('manageMasters');
  const data = getData();
  const existing = data.farms.find((f) => f.id === input.id);
  const farm: Farm = {
    id: existing?.id ?? newId(),
    name: requireText(input.name, 'err.nameRequired'),
    ownerName: requireText(input.ownerName, 'err.ownerRequired'),
    phone: optionalText(input.phone),
    village: optionalText(input.village),
    district: optionalText(input.district),
    location: optionalText(input.location),
    createdAt: existing?.createdAt ?? nowISO(),
  };
  await commit({ farms: upserted(data.farms, farm) });
  await activityLogger.log({
    action: existing ? 'FARM_UPDATED' : 'FARM_CREATED',
    module: 'FARM',
    description: `${existing ? 'Updated' : 'Created'} farm ${farm.name}`,
    oldValue: existing?.name,
    newValue: farm.name,
    entityId: farm.id,
  });
  return farm;
}

/* ------------------------------------------------------------ varieties */

export interface VarietyInput {
  id?: string;
  nameEn: string;
  nameTa?: string;
  active?: boolean;
}

export async function saveVariety(input: VarietyInput): Promise<Variety> {
  requireActor('manageMasters');
  const data = getData();
  const existing = data.varieties.find((v) => v.id === input.id);
  const nameEn = requireText(input.nameEn, 'err.nameRequired');
  if (
    data.varieties.some((v) => v.id !== existing?.id && v.nameEn.toLowerCase() === nameEn.toLowerCase())
  ) {
    throw new AppError('err.duplicate');
  }
  const variety: Variety = {
    id: existing?.id ?? newId(),
    nameEn,
    nameTa: optionalText(input.nameTa),
    active: input.active ?? existing?.active ?? true,
    createdAt: existing?.createdAt ?? nowISO(),
  };
  await commit({ varieties: upserted(data.varieties, variety) });
  const toggled = existing && existing.active !== variety.active;
  await activityLogger.log({
    action: toggled ? (variety.active ? 'VARIETY_ENABLED' : 'VARIETY_DISABLED') : existing ? 'VARIETY_UPDATED' : 'VARIETY_CREATED',
    module: 'VARIETY',
    description: `${existing ? 'Updated' : 'Added'} banana variety ${variety.nameEn}`,
    oldValue: existing ? `${existing.nameEn} / ${existing.active ? 'active' : 'disabled'}` : undefined,
    newValue: `${variety.nameEn} / ${variety.active ? 'active' : 'disabled'}`,
    entityId: variety.id,
  });
  return variety;
}

/* ------------------------------------------------- brokers & incharges */

export interface PartyInput {
  id?: string;
  name: string;
  phone?: string;
  defaultCommission?: CommissionConfig;
  active?: boolean;
}

export async function saveBroker(input: PartyInput): Promise<Broker> {
  requireActor('manageMasters');
  const data = getData();
  const existing = data.brokers.find((b) => b.id === input.id);
  const broker: Broker = {
    id: existing?.id ?? newId(),
    name: requireText(input.name, 'err.nameRequired'),
    phone: optionalText(input.phone),
    defaultCommission: normaliseCommission(input.defaultCommission),
    active: input.active ?? existing?.active ?? true,
    createdAt: existing?.createdAt ?? nowISO(),
  };
  await commit({ brokers: upserted(data.brokers, broker) });
  await activityLogger.log({
    action: existing ? 'BROKER_UPDATED' : 'BROKER_CREATED',
    module: 'BROKER',
    description: `${existing ? 'Updated' : 'Added'} broker ${broker.name}`,
    oldValue: existing?.name,
    newValue: broker.name,
    entityId: broker.id,
  });
  return broker;
}

export async function saveIncharge(input: PartyInput): Promise<Incharge> {
  requireActor('manageMasters');
  const data = getData();
  const existing = data.incharges.find((b) => b.id === input.id);
  const incharge: Incharge = {
    id: existing?.id ?? newId(),
    name: requireText(input.name, 'err.nameRequired'),
    phone: optionalText(input.phone),
    defaultCommission: normaliseCommission(input.defaultCommission),
    active: input.active ?? existing?.active ?? true,
    createdAt: existing?.createdAt ?? nowISO(),
  };
  await commit({ incharges: upserted(data.incharges, incharge) });
  await activityLogger.log({
    action: existing ? 'INCHARGE_UPDATED' : 'INCHARGE_CREATED',
    module: 'INCHARGE',
    description: `${existing ? 'Updated' : 'Added'} incharge ${incharge.name}`,
    oldValue: existing?.name,
    newValue: incharge.name,
    entityId: incharge.id,
  });
  return incharge;
}

/* ------------------------------------------------------ deduction rules */

export interface DeductionRuleInput {
  id?: string;
  name: string;
  brokerId?: string;
  kgPerThaar: string;
  active?: boolean;
}

export async function saveDeductionRule(input: DeductionRuleInput): Promise<DeductionRule> {
  requireActor('manageDeductions');
  const data = getData();
  const existing = data.deductionRules.find((r) => r.id === input.id);
  const kgPerThaar = parseDecimal(input.kgPerThaar, { maxDecimals: 3 });
  if (kgPerThaar === null) throw new AppError('err.weightInvalid');
  const rule: DeductionRule = {
    id: existing?.id ?? newId(),
    name: requireText(input.name, 'err.nameRequired'),
    brokerId: input.brokerId || undefined,
    kgPerThaar,
    active: input.active ?? existing?.active ?? true,
    createdAt: existing?.createdAt ?? nowISO(),
  };
  await commit({ deductionRules: upserted(data.deductionRules, rule) });
  await activityLogger.log({
    action: 'DEDUCTION_RULE_SAVED',
    module: 'DEDUCTION',
    description: `${existing ? 'Changed' : 'Created'} deduction rule ${rule.name}`,
    oldValue: existing ? `${existing.kgPerThaar} KG per Thaar` : undefined,
    newValue: `${rule.kgPerThaar} KG per Thaar`,
    entityId: rule.id,
  });
  return rule;
}

/* ---------------------------------------------------------- daily rates */

/**
 * Rates are append-only history: a new row for the same variety and date
 * supersedes the earlier one without erasing it.
 */
export async function saveDailyRate(input: {
  varietyId: string;
  date: string;
  ratePerKg: string;
}): Promise<DailyRate> {
  requireActor('manageRates');
  const data = getData();
  if (!data.varieties.some((v) => v.id === input.varietyId)) throw new AppError('err.notFound');
  if (!isValidDate(input.date)) throw new AppError('err.dateInvalid');
  const rate = parseDecimal(input.ratePerKg, { maxDecimals: 2 });
  if (rate === null || !D(rate).gt(0)) throw new AppError('err.rateInvalid');

  const previous = data.dailyRates
    .filter((r) => r.varietyId === input.varietyId && r.date === input.date)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const row: DailyRate = {
    id: newId(),
    varietyId: input.varietyId,
    date: input.date,
    ratePerKg: rate,
    createdAt: nowISO(),
  };
  await commit({ dailyRates: [...data.dailyRates, row] });
  await activityLogger.log({
    action: previous ? 'RATE_UPDATED' : 'RATE_ADDED',
    module: 'RATE',
    description: `Rate for ${data.varieties.find((v) => v.id === input.varietyId)?.nameEn} on ${input.date}`,
    oldValue: previous ? `₹${previous.ratePerKg}/KG` : undefined,
    newValue: `₹${rate}/KG`,
    entityId: row.id,
  });
  return row;
}
