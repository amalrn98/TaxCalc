import Decimal from 'decimal.js';

// Configure high-precision decimal arithmetic for monetary calculations (README §5.3)
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
});

export function dec(value: number | string | Decimal): Decimal {
  if (value instanceof Decimal) return value;
  if (typeof value === 'number' && !Number.isFinite(value)) return new Decimal(0);
  try {
    return new Decimal(value);
  } catch {
    return new Decimal(0);
  }
}

export function decNonNegative(value: number | string | Decimal): Decimal {
  const d = dec(value);
  return d.isNegative() ? new Decimal(0) : d;
}

export function decMin(a: Decimal, b: Decimal): Decimal {
  return Decimal.min(a, b);
}

export function decMax(a: Decimal, b: Decimal): Decimal {
  return Decimal.max(a, b);
}

/** Round to 2 decimal places (minor currency units) and return JS number for display/JSON */
export function toMoney(value: Decimal): number {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();
}

/** Round to 4 decimal places for rates/percentages */
export function toRate(value: Decimal): number {
  return value.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();
}

/** Exact fixed-2 string representation for immutable audit records */
export function toMoneyString(value: Decimal): string {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}
