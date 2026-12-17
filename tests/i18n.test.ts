import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALLOCATIONS,
  EXPENSE_CATEGORIES,
  HARVEST_STATUSES,
  LOG_MODULES,
  PARTIES,
  PAYMENT_MODES,
  PAY_STATUSES,
  REPORT_TYPES,
  ROLES,
  SETTLEMENT_STATUSES,
  SLOT_STATUSES,
} from '@/constants/enums';
import { COMMISSION_METHODS } from '@/calculations/commission';
import en from '@/localization/en.json';
import ta from '@/localization/ta.json';

type Dict = { [k: string]: string | Dict };

function flatten(obj: Dict, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') out[key] = v;
    else Object.assign(out, flatten(v, key));
  }
  return out;
}

const EN = flatten(en as Dict);
const TA = flatten(ta as Dict);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

const FILES = [...sourceFiles('src'), ...sourceFiles('app')];
const namespaces = new Set(Object.keys(en));

/** Every translation key the code references literally. */
function usedKeys(): Map<string, string> {
  const used = new Map<string, string>();
  const add = (key: string, file: string) => {
    if (!used.has(key)) used.set(key, file);
  };
  for (const file of FILES) {
    const text = readFileSync(file, 'utf8');
    // explicit translate calls: any literal must exist
    for (const m of text.matchAll(/\bt\(\s*['"]([^'"$]+)['"]/g)) add(m[1], file);
    // other dotted literals that start with a known namespace (labels, error keys...)
    for (const m of text.matchAll(/['"]([a-z][A-Za-z]*(?:\.[A-Za-z_]+)+)['"]/g)) {
      if (namespaces.has(m[1].split('.')[0])) add(m[1], file);
    }
    // report column helper: col('harvests') -> report.col.harvests
    for (const m of text.matchAll(/\bcol\(\s*'([A-Za-z]+)'\s*\)/g)) add(`report.col.${m[1]}`, file);
    // report titles come from the REPORT_TYPES enumeration below
  }
  return used;
}

function actionNames(): Set<string> {
  const names = new Set<string>();
  for (const file of FILES) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!/\baction:/.test(line)) continue;
      for (const m of line.matchAll(/'([A-Z]+(?:_[A-Z]+)+)'/g)) names.add(m[1]);
    }
  }
  return names;
}

describe('translations', () => {
  test('English and Tamil have exactly the same keys', () => {
    expect(Object.keys(TA).sort()).toEqual(Object.keys(EN).sort());
  });

  test('no empty strings and matching {{placeholders}}', () => {
    for (const [key, value] of Object.entries(EN)) {
      expect(value.trim(), `empty en: ${key}`).not.toBe('');
      expect((TA[key] ?? '').trim(), `empty ta: ${key}`).not.toBe('');
      const ph = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
      expect(ph(TA[key] ?? ''), `placeholders differ: ${key}`).toEqual(ph(value));
    }
  });

  test('every key used in the code exists', () => {
    const missing = [...usedKeys()].filter(([key]) => !(key in EN)).map(([key, file]) => `${key}  (${file})`);
    expect(missing).toEqual([]);
  });

  test('every enum value has a label', () => {
    const wanted: string[] = [
      ...ROLES.map((v) => `role.${v}`),
      ...EXPENSE_CATEGORIES.map((v) => `expenseCategory.${v}`),
      ...ALLOCATIONS.map((v) => `allocation.${v}`),
      ...PAYMENT_MODES.map((v) => `paymentMode.${v}`),
      ...COMMISSION_METHODS.map((v) => `commissionMethod.${v}`),
      ...SETTLEMENT_STATUSES.map((v) => `status.${v}`),
      'status.NONE',
      'status.CONFIRMED',
      'status.DISPUTED',
      'status.PENDING',
      ...HARVEST_STATUSES.map((v) => `harvestStatus.${v}`),
      ...SLOT_STATUSES.map((v) => `slotStatus.${v}`),
      ...PARTIES.map((v) => `party.${v}`),
      ...PAY_STATUSES.map((v) => `payStatus.${v}`),
      ...LOG_MODULES.map((v) => `logModule.${v}`),
      ...REPORT_TYPES.map((v) => `report.${v}`),
      ...[...actionNames()].map((v) => `log.action.${v}`),
    ];
    expect(wanted.filter((k) => !(k in EN))).toEqual([]);
  });

  test('every expense / payment label used by invoices exists', () => {
    for (const lang of [EN, TA]) {
      for (const c of EXPENSE_CATEGORIES) expect(lang[`expenseCategory.${c}`]).toBeTruthy();
      for (const p of PAY_STATUSES) expect(lang[`payStatus.${p}`]).toBeTruthy();
    }
  });
});

// Used by the author to list what is required: `bun test tests/i18n.test.ts -t list`
test('list required keys', () => {
  if (!process.env.LIST_KEYS) return;
  const keys = new Set<string>([...usedKeys().keys()]);
  for (const v of ROLES) keys.add(`role.${v}`);
  console.log([...keys].sort().join('\n'));
});
