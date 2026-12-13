import { COUNTRY_META, type CountryCode } from './taxTypes';

export function formatMoney(
  amount: number,
  country: CountryCode = 'US',
  showCents = false
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const meta = COUNTRY_META[country];
  if (country === 'CA' || country === 'AU') {
    const sign = safe < 0 ? '-' : '';
    const formatted = new Intl.NumberFormat(meta.locale, {
      minimumFractionDigits: showCents ? 2 : 0,
      maximumFractionDigits: showCents ? 2 : 0,
    }).format(Math.abs(safe));
    return `${sign}${meta.symbol}${formatted}`;
  }
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency: meta.currency,
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  }).format(safe);
}

export function formatCurrency(amount: number, showCents = false): string {
  return formatMoney(amount, 'US', showCents);
}

export function formatCompactPreset(amount: number, country: CountryCode): string {
  if (country === 'IN') {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(amount % 10000000 === 0 ? 0 : 1)}Cr`;
    return `₹${(amount / 100000).toFixed(amount % 100000 === 0 ? 0 : 1)}L`;
  }
  const symbol = COUNTRY_META[country].symbol;
  return `${symbol}${Math.round(amount / 1000)}k`;
}

export function formatPercent(rate: number, decimals = 1): string {
  const safe = Number.isFinite(rate) ? rate : 0;
  return `${safe.toFixed(decimals)}%`;
}

export function formatBracketRange(
  min: number,
  max: number | null,
  country: CountryCode = 'US'
): string {
  if (max === null) {
    return `${formatMoney(min, country)}+`;
  }
  return `${formatMoney(min, country)} – ${formatMoney(max, country)}`;
}

export function parseNumericInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}
