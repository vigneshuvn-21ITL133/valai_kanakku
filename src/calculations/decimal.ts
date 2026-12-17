import Decimal from 'decimal.js';

// Financial maths must never use binary floating point.
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type DecimalInput = Decimal.Value;

export const D = (value: DecimalInput | null | undefined): Decimal =>
  new Decimal(value ?? 0);

export const ZERO = '0';

/**
 * Parse text typed by a user. Returns a normalised decimal string,
 * or `null` when the text is not a valid number.
 * Accepts a comma as the decimal separator.
 */
export function parseDecimal(
  text: string,
  opts: { allowNegative?: boolean; maxDecimals?: number } = {},
): string | null {
  const cleaned = text.trim().replace(',', '.');
  const pattern = opts.allowNegative ? /^-?(\d+\.?\d*|\.\d+)$/ : /^(\d+\.?\d*|\.\d+)$/;
  if (!pattern.test(cleaned)) return null;
  const value = new Decimal(cleaned);
  if (opts.maxDecimals !== undefined && value.decimalPlaces() > opts.maxDecimals) {
    return null;
  }
  return value.toFixed();
}

/** Money, rounded half-up to 2 decimals, always with 2 decimals. */
export const money = (v: DecimalInput | null | undefined): string =>
  D(v).toDecimalPlaces(2).toFixed(2);

/** Weight in KG, rounded to 3 decimals, trailing zeros removed. */
export const kg = (v: DecimalInput | null | undefined): string =>
  D(v).toDecimalPlaces(3).toFixed();

export const sum = (values: DecimalInput[]): Decimal =>
  values.reduce<Decimal>((acc, v) => acc.plus(v), new Decimal(0));

/** `₹1,23,456.50` with Indian digit grouping. */
export function formatRupees(v: DecimalInput | null | undefined): string {
  const fixed = money(v);
  const negative = fixed.startsWith('-');
  const [intPart, frac] = (negative ? fixed.slice(1) : fixed).split('.');
  let grouped: string;
  if (intPart.length <= 3) {
    grouped = intPart;
  } else {
    const last3 = intPart.slice(-3);
    const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    grouped = `${rest},${last3}`;
  }
  return `${negative ? '-' : ''}₹${grouped}.${frac}`;
}

export const formatKg = (v: DecimalInput | null | undefined): string => `${kg(v)} KG`;
