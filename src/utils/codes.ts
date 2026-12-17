/** Next harvest code such as `VH-2026-004`, never reusing an existing number. */
export function nextHarvestCode(year: number, existingCodes: string[]): string {
  const prefix = `VH-${year}-`;
  const max = existingCodes
    .filter((c) => c.startsWith(prefix))
    .map((c) => Number.parseInt(c.slice(prefix.length), 10))
    .filter((n) => Number.isFinite(n))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}

/**
 * Invoice number such as `INV-2026-0003`. Revisions of an invoice for the same
 * settlement get an `-R2`, `-R3`... suffix so earlier versions stay traceable.
 */
export function nextInvoiceNumber(
  year: number,
  existingNumbers: string[],
  revision = 1,
  baseNumber?: string,
): string {
  if (baseNumber) return revision > 1 ? `${baseNumber}-R${revision}` : baseNumber;
  const prefix = `INV-${year}-`;
  const max = existingNumbers
    .filter((n) => n.startsWith(prefix))
    .map((n) => Number.parseInt(n.slice(prefix.length), 10))
    .filter((n) => Number.isFinite(n))
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}
