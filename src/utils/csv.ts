function cell(value: string | number | undefined | null): string {
  const s = value === undefined || value === null ? '' : String(value);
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
