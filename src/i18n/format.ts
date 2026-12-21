import { getLocale, INTL_TAG, type Locale } from './locale';

const SEPARATORS: Record<Locale, { group: string; decimal: string }> = {
  ro: { group: '.', decimal: ',' },
  en: { group: ',', decimal: '.' },
};

const FLOPS_PREFIXES = ['', 'k', 'M', 'G', 'T', 'P', 'E'] as const;
const POWER_PREFIXES = ['', 'k', 'M', 'G'] as const;

export interface NumberOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

// Digits only (no grouping): grouping is applied below so that 1234 reads "1.234" in ro,
// which Intl does not do by default (ro skips grouping for four-digit numbers).
const digitFormatters = new Map<string, Intl.NumberFormat>();

function plainDigits(value: number, min: number, max: number): string {
  const key = `${min}:${max}`;
  let formatter = digitFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-US', {
      useGrouping: false,
      minimumFractionDigits: min,
      maximumFractionDigits: max,
    });
    digitFormatters.set(key, formatter);
  }
  return formatter.format(value);
}

/** Formats a number with the locale's separators. Default: up to 3 decimals. */
export function formatNumber(value: number, options: NumberOptions = {}, locale: Locale = getLocale()): string {
  const min = options.minimumFractionDigits ?? 0;
  const max = Math.max(options.maximumFractionDigits ?? 3, min);
  const body = plainDigits(Math.abs(value), min, max);
  const isZero = /^[0.]*$/.test(body);
  const negative = value < 0 && !isZero;
  const { group, decimal } = SEPARATORS[locale];
  const [integer = '', fraction] = body.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  return `${negative ? '-' : ''}${grouped}${fraction === undefined ? '' : decimal + fraction}`;
}

/** Money in dollars: "$1.234" (ro), "$1,234" (en). Cents shown only when present. */
export function formatMoney(usd: number, locale: Locale = getLocale()): string {
  const body = formatNumber(Math.abs(usd), { maximumFractionDigits: 2 }, locale);
  const negative = usd < 0 && body !== '0';
  return `${negative ? '-' : ''}$${body}`;
}

/** Scales by powers of 1000 to the largest prefix that keeps the value below 1000. */
function formatScaled(value: number, unit: string, prefixes: readonly string[], locale: Locale): string {
  let scaled = Math.abs(value);
  let index = 0;
  while (index < prefixes.length - 1 && scaled >= 1000) {
    scaled /= 1000;
    index += 1;
  }
  // One decimal can round up to 1000 (999.96 k): move to the next prefix.
  if (Number(scaled.toFixed(1)) >= 1000 && index < prefixes.length - 1) {
    scaled /= 1000;
    index += 1;
  }
  const signed = value < 0 ? -scaled : scaled;
  return `${formatNumber(signed, { maximumFractionDigits: 1 }, locale)} ${prefixes[index] ?? ''}${unit}`;
}

/** Operations per second: "12,5 kFLOPS" (ro), "12.5 kFLOPS" (en). */
export function formatFlops(flops: number, locale: Locale = getLocale()): string {
  return formatScaled(flops, 'FLOPS', FLOPS_PREFIXES, locale);
}

/** Power in watts: "1,5 kW" (ro), "1.5 kW" (en). */
export function formatPower(watts: number, locale: Locale = getLocale()): string {
  return formatScaled(watts, 'W', POWER_PREFIXES, locale);
}

/** Temperature in Celsius: "74 °C", one decimal at most. */
export function formatTemp(celsius: number, locale: Locale = getLocale()): string {
  return `${formatNumber(celsius, { maximumFractionDigits: 1 }, locale)} °C`;
}

const monthYearFormatters: Record<Locale, Intl.DateTimeFormat> = {
  ro: new Intl.DateTimeFormat(INTL_TAG.ro, { year: 'numeric', month: 'short', timeZone: 'UTC' }),
  en: new Intl.DateTimeFormat(INTL_TAG.en, { year: 'numeric', month: 'short', timeZone: 'UTC' }),
};

/** First day of each month (1-based) in a fixed 365-day year with no leap day. */
const MONTH_FIRST_DAYS = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335] as const;

/**
 * Month and year of a day in a year: "mar. 1949" (ro), "Mar 1949" (en).
 * Fixed 365-day calendar, same as the sim (dayOfYear is 1-based, in [1, 366)): day 1 is January 1st,
 * day 60 is March 1st, fractions are floored, values below 1 read as January and values past 365 as December.
 * Leap years get no extra day, so the same day-of-year always falls in the same month.
 */
export function formatDate(year: number, dayOfYear: number, locale: Locale = getLocale()): string {
  const day = Math.floor(dayOfYear);
  let month = 0;
  MONTH_FIRST_DAYS.forEach((firstDay, index) => {
    if (day >= firstDay) month = index;
  });
  // Day 1 of the month is always valid, so the year never depends on leap rules.
  const date = new Date(0);
  date.setUTCFullYear(year, month, 1);
  return monthYearFormatters[locale].format(date);
}
