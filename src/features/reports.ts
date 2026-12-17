import { kg, money, sum } from '@/calculations/decimal';
import type { ReportType } from '@/constants/enums';
import type { DataSnapshot, HarvestSession, Language, Settlement, SettlementSnapshot } from '@/types';
import { isoWeekKey, monthKey } from '@/utils/dates';
import {
  activeSettlement,
  byId,
  liveSnapshot,
  paymentSummaryFor,
  varietyName,
} from './queries';

/**
 * A report is a grid of strings. A cell that starts with `t:` is an i18n key the
 * screen / CSV exporter translates (for example `t:status.APPROVED`).
 */
export interface Report {
  type: ReportType;
  columns: string[];
  rows: string[][];
}

export interface ReportOptions {
  lang: Language;
  /** Inclusive `YYYY-MM-DD` bounds on the harvest date. */
  from?: string;
  to?: string;
}

interface Summary {
  harvest: HarvestSession;
  settlement?: Settlement;
  snapshot: SettlementSnapshot;
}

/** Approved / pending settlements use their stored snapshot; others are calculated live. */
function summaries(data: DataSnapshot, opts: ReportOptions): Summary[] {
  return data.harvests
    .filter((h) => (!opts.from || h.date >= opts.from) && (!opts.to || h.date <= opts.to))
    .sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code))
    .map((harvest) => {
      const settlement = activeSettlement(data, harvest.id);
      return { harvest, settlement, snapshot: settlement?.snapshot ?? liveSnapshot(data, harvest) };
    });
}

function group<T>(list: T[], keyOf: (item: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const item of list) {
    const key = keyOf(item);
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}

const col = (name: string) => `report.col.${name}`;

function production(items: Summary[]): string[] {
  return [
    String(items.length),
    String(items.reduce((n, s) => n + s.snapshot.thaarCount, 0)),
    kg(sum(items.map((s) => s.snapshot.grossKg))),
    kg(sum(items.map((s) => s.snapshot.netKg))),
    money(sum(items.map((s) => s.snapshot.bananaValue))),
  ];
}

const PRODUCTION_COLUMNS = [
  col('harvests'),
  col('thaars'),
  col('grossKg'),
  col('netKg'),
  col('value'),
];

export function buildReport(type: ReportType, data: DataSnapshot, opts: ReportOptions): Report {
  const all = summaries(data, opts);

  switch (type) {
    case 'daily':
    case 'weekly':
    case 'monthly': {
      const keyOf = (s: Summary) =>
        type === 'daily' ? s.harvest.date : type === 'weekly' ? isoWeekKey(s.harvest.date) : monthKey(s.harvest.date);
      return {
        type,
        columns: [col(type === 'daily' ? 'date' : type === 'weekly' ? 'week' : 'month'), ...PRODUCTION_COLUMNS],
        rows: group(all, keyOf).map(([key, items]) => [key, ...production(items)]),
      };
    }

    case 'farm':
      return {
        type,
        columns: [col('farm'), ...PRODUCTION_COLUMNS],
        rows: group(all, (s) => byId(data.farms, s.harvest.farmId)?.name ?? '—').map(([key, items]) => [
          key,
          ...production(items),
        ]),
      };

    case 'variety':
      return {
        type,
        columns: [col('variety'), ...PRODUCTION_COLUMNS],
        rows: group(all, (s) => varietyName(byId(data.varieties, s.harvest.varietyId), opts.lang)).map(
          ([key, items]) => [key, ...production(items)],
        ),
      };

    case 'brokerCommission':
    case 'inchargeCommission': {
      const isBroker = type === 'brokerCommission';
      const withSettlement = all.filter((s) => s.settlement);
      const nameOf = (s: Summary) =>
        (isBroker
          ? byId(data.brokers, s.harvest.brokerId)?.name
          : byId(data.incharges, s.harvest.inchargeId)?.name) ?? '—';
      return {
        type,
        columns: [col(isBroker ? 'broker' : 'incharge'), col('harvests'), col('commission'), col('expensesCharged'), col('netCommission')],
        rows: group(withSettlement, nameOf).map(([key, items]) => [
          key,
          String(items.length),
          money(sum(items.map((s) => (isBroker ? s.snapshot.brokerCommission : s.snapshot.inchargeCommission)))),
          money(sum(items.map((s) => (isBroker ? s.snapshot.brokerExpenses : s.snapshot.inchargeExpenses)))),
          money(sum(items.map((s) => (isBroker ? s.snapshot.brokerNetCommission : s.snapshot.inchargeNetCommission)))),
        ]),
      };
    }

    case 'expense': {
      const inRange = new Set(all.map((s) => s.harvest.id));
      const expenses = data.expenses.filter((e) => inRange.has(e.harvestId));
      const total = (list: typeof expenses) => money(sum(list.map((e) => e.amount)));
      return {
        type,
        columns: [col('category'), col('count'), col('amount'), 'allocation.FARMER', 'allocation.BROKER', 'allocation.INCHARGE', 'allocation.NONE'],
        rows: group(expenses, (e) => e.category).map(([key, list]) => [
          `t:expenseCategory.${key}`,
          String(list.length),
          total(list),
          total(list.filter((e) => e.allocation === 'FARMER')),
          total(list.filter((e) => e.allocation === 'BROKER')),
          total(list.filter((e) => e.allocation === 'INCHARGE')),
          total(list.filter((e) => e.allocation === 'NONE')),
        ]),
      };
    }

    case 'settlement':
      return {
        type,
        columns: [col('harvest'), col('date'), col('farm'), col('variety'), col('netKg'), col('value'), col('finalAmount'), col('status')],
        rows: all.map((s) => [
          s.harvest.code,
          s.harvest.date,
          byId(data.farms, s.harvest.farmId)?.name ?? '—',
          varietyName(byId(data.varieties, s.harvest.varietyId), opts.lang),
          kg(s.snapshot.netKg),
          money(s.snapshot.bananaValue),
          money(s.snapshot.finalAmount),
          `t:status.${s.settlement?.status ?? 'NONE'}`,
        ]),
      };

    case 'pending': {
      const rows: string[][] = [];
      for (const s of all) {
        if (s.settlement?.status !== 'APPROVED') continue;
        const pay = paymentSummaryFor(data, s.settlement);
        if (Number(pay.balance) <= 0) continue;
        const farm = byId(data.farms, s.harvest.farmId);
        rows.push([
          s.harvest.code,
          farm?.name ?? '—',
          farm?.ownerName ?? '—',
          money(s.snapshot.finalAmount),
          pay.paid,
          pay.balance,
        ]);
      }
      return {
        type,
        columns: [col('harvest'), col('farm'), col('owner'), col('finalAmount'), col('paid'), col('balance')],
        rows,
      };
    }
  }
}

/** Translate `t:` cells and column keys so a report can be shown or exported. */
export function localiseReport(report: Report, t: (key: string) => string): { columns: string[]; rows: string[][] } {
  const cell = (c: string) => (c.startsWith('t:') ? t(c.slice(2)) : c);
  return {
    columns: report.columns.map((c) => t(c)),
    rows: report.rows.map((r) => r.map(cell)),
  };
}
