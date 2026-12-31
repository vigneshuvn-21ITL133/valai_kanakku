/** A plain decimal number such as `-12.50`; these must stay numeric. */
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;
/** First visible character that makes a spreadsheet read the cell as a formula. */
const FORMULA_START = /^[\u0000-\u0020\u007f-\u00a0\u200b-\u200f\u2028\u2029\ufeff]*[=+\-@]/;

/**
 * Neutralise spreadsheet formulas in user-controlled text: a leading apostrophe makes Excel,
 * Sheets and LibreOffice show the text as-is. Numbers (typed number or plain decimal string,
 * including negatives) are left untouched. Tab and carriage return starts are covered by the
 * leading-character class above.
 */
export function neutralizeFormula(s: string): string {
  if (PLAIN_NUMBER.test(s)) return s;
  return FORMULA_START.test(s) ? `'${s}` : s;
}

function cell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? '' : String(value);
  const s = typeof value === 'number' ? raw : neutralizeFormula(raw);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * RFC-4180 style CSV. A UTF-8 BOM is prepended so Excel shows Tamil text correctly.
 */
export function toCsv(
  columns: string[],
  rows: (string | number | undefined | null)[][],
): string {
  const lines = [columns, ...rows].map((r) => r.map(cell).join(','));
  return `﻿${lines.join('\r\n')}\r\n`;
}
