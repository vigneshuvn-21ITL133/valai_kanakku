import { describe, expect, test } from 'bun:test';
import { emptyData } from '@/constants/collections';
import { buildBackup, validateBackup } from '@/services/backup/backup';
import { isoWeekKey, isValidDate, formatDate, monthKey } from '@/utils/dates';
import { nextHarvestCode, nextInvoiceNumber } from '@/utils/codes';
import { toCsv } from '@/utils/csv';
import { escapeHtml } from '@/utils/html';

describe('backup validation', () => {
  const sample = () => {
    const data = emptyData();
    data.harvests.push({ id: 'h1' } as never);
    data.slots.push({ id: 's1', harvestId: 'h1' } as never);
    data.thaars.push({ id: 't1', slotId: 's1', harvestId: 'h1' } as never);
    return buildBackup(data, undefined, '1.0.0', new Date('2026-12-15T12:00:00Z'));
  };

  test('accepts a backup it produced', () => {
    const check = validateBackup(JSON.parse(JSON.stringify(sample())));
    expect(check.ok).toBe(true);
    if (check.ok) expect(check.counts.thaars).toBe(1);
  });

  test('accepts an empty backup', () => {
    expect(validateBackup(buildBackup(emptyData(), undefined, '1.0.0')).ok).toBe(true);
  });

  test('rejects files that are not VazhaiKanakku backups', () => {
    expect(validateBackup({ hello: 'world' })).toMatchObject({ ok: false, error: 'err.backupNotVazhai' });
    expect(validateBackup('text')).toMatchObject({ ok: false });
    expect(validateBackup(null)).toMatchObject({ ok: false });
  });

  test('rejects missing collections, duplicate ids and broken references', () => {
    const missing = JSON.parse(JSON.stringify(sample()));
    delete missing.collections.farms;
    expect(validateBackup(missing)).toMatchObject({ ok: false, error: 'err.backupInvalid' });

    const dup = JSON.parse(JSON.stringify(sample()));
    dup.collections.harvests.push({ id: 'h1' });
    expect(validateBackup(dup)).toMatchObject({ ok: false, error: 'err.backupDuplicate' });

    const broken = JSON.parse(JSON.stringify(sample()));
    broken.collections.thaars[0].slotId = 'nope';
    expect(validateBackup(broken)).toMatchObject({ ok: false, error: 'err.backupBroken' });
  });

  test('rejects backups from a newer format', () => {
    const newer = JSON.parse(JSON.stringify(sample()));
    newer.formatVersion = 99;
    expect(validateBackup(newer)).toMatchObject({ ok: false, error: 'err.backupNewer' });
  });
});

describe('codes', () => {
  test('harvest codes increment and never reuse a number', () => {
    expect(nextHarvestCode(2026, [])).toBe('VH-2026-001');
    expect(nextHarvestCode(2026, ['VH-2026-001', 'VH-2026-007'])).toBe('VH-2026-008');
    expect(nextHarvestCode(2027, ['VH-2026-007'])).toBe('VH-2027-001');
  });
  test('invoice numbers and revisions', () => {
    expect(nextInvoiceNumber(2026, [])).toBe('INV-2026-0001');
    expect(nextInvoiceNumber(2026, ['INV-2026-0001', 'INV-2026-0002-R2'])).toBe('INV-2026-0003');
    expect(nextInvoiceNumber(2026, [], 2, 'INV-2026-0001')).toBe('INV-2026-0001-R2');
    expect(nextInvoiceNumber(2026, [], 1, 'INV-2026-0001')).toBe('INV-2026-0001');
  });
});

describe('dates', () => {
  test('validation and formatting', () => {
    expect(isValidDate('2026-12-15')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('15-12-2026')).toBe(false);
    expect(formatDate('2026-12-15')).toBe('15-12-2026');
  });
  test('week and month keys', () => {
    expect(isoWeekKey('2026-12-15')).toBe('2026-W51');
    expect(isoWeekKey('2026-01-01')).toBe('2026-W01');
    expect(isoWeekKey('2027-01-01')).toBe('2026-W53');
    expect(monthKey('2026-12-15')).toBe('2026-12');
  });
});

describe('csv and html', () => {
  test('csv quoting and BOM', () => {
    const csv = toCsv(['a', 'b'], [['x,y', 'say "hi"'], ['நேந்திரன்', 3]]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"x,y","say ""hi"""');
    expect(csv).toContain('நேந்திரன்,3');
  });
  test('html escaping', () => {
    expect(escapeHtml('<b>"A&B"</b>')).toBe('&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;');
    expect(escapeHtml(undefined)).toBe('');
  });
});

describe('CSV formula injection (issue #11, section 8)', () => {
  const line = (v: string | number) => toCsv(['c'], [[v]]).split('\r\n')[1];
  test('dangerous prefixes are neutralised', () => {
    for (const bad of ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '=HYPERLINK("http://x","y")']) {
      expect(line(bad)).toContain(`'${bad.replace(/"/g, '""')}`);
    }
  });
  test('leading whitespace, tab and CR do not hide a formula', () => {
    expect(line('  =1+1')).toBe("'  =1+1");
    expect(line('\t=1+1')).toBe("'\t=1+1");
    expect(line('\r=1+1').startsWith('"\'')).toBe(true);
  });
  test('legitimate negative numbers stay numeric', () => {
    expect(line(-12.5)).toBe('-12.5');
    expect(line('-12.50')).toBe('-12.50');
    expect(line('0')).toBe('0');
  });
  test('normal text and CSV escaping are unchanged', () => {
    expect(line('Ramu')).toBe('Ramu');
    expect(line('a,b')).toBe('"a,b"');
    expect(line('say "hi"')).toBe('"say ""hi"""');
    expect(line('l1\nl2')).toBe('"l1\nl2"');
    expect(line('=a,b')).toBe(`"'=a,b"`);
  });
});
