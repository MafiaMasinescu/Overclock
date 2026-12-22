import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from './en';
import { formatDate, formatFlops, formatMoney, formatNumber, formatPower, formatTemp } from './format';
import { getLocale, setLocale, subscribeLocale, type Locale } from './locale';
import { ro, type TranslationKey } from './ro';
import { t, type MessageKey } from './index';
import { translate, type Catalogs } from './translate';

const fixtures: Catalogs = {
  ro: {
    'greet': 'Salut, {name}!',
    'count.stars': 'Ai {count} stele.',
    'item.one': '{count} articol',
    'item.few': '{count} articole',
    'item.other': '{count} de articole',
    'only.ro': 'Doar în română',
    'plain': 'Simplu',
  },
  en: {
    'item.one': '{count} item',
    'item.other': '{count} items',
    'plain': 'Plain',
  },
};

describe('interpolation', () => {
  it('replaces {name} with the string param', () => {
    expect(translate('ro', 'greet', { name: 'Ana' }, fixtures)).toBe('Salut, Ana!');
  });

  it('leaves placeholders without a matching param untouched', () => {
    expect(translate('ro', 'greet', {}, fixtures)).toBe('Salut, {name}!');
    expect(translate('ro', 'greet', undefined, fixtures)).toBe('Salut, {name}!');
  });

  it('formats number params for the locale', () => {
    const catalogs: Catalogs = { ro: { 'n': 'Total: {n}' }, en: {} };
    expect(translate('ro', 'n', { n: 1234 }, catalogs)).toBe('Total: 1.234');
    expect(translate('en', 'n', { n: 1234 }, catalogs)).toBe('Total: 1,234');
  });

  it('does not treat prototype names as params', () => {
    expect(translate('ro', 'greet', {}, fixtures)).toBe('Salut, {name}!');
    const catalogs: Catalogs = { ro: { 'p': 'x {constructor}' }, en: {} };
    expect(translate('ro', 'p', {}, catalogs)).toBe('x {constructor}');
  });
});

describe('plural forms', () => {
  it.each([
    [1, '1 articol'],
    [2, '2 articole'],
    [19, '19 articole'],
    [0, '0 articole'],
    [20, '20 de articole'],
    // CLDR: numbers ending in 01 (101) take the "few" form, as Intl.PluralRules reports.
    [101, '101 articole'],
  ])('ro count %i -> %s', (count, expected) => {
    expect(translate('ro', 'item', { count }, fixtures)).toBe(expected);
  });

  it.each([
    [1, '1 item'],
    [0, '0 items'],
    [2, '2 items'],
    [20, '20 items'],
  ])('en count %i -> %s', (count, expected) => {
    expect(translate('en', 'item', { count }, fixtures)).toBe(expected);
  });

  it('uses the plain key when the key has no plural forms', () => {
    expect(translate('ro', 'plain', { count: 5 }, fixtures)).toBe('Simplu');
  });

  it('falls back to .other when the category is missing', () => {
    const catalogs: Catalogs = { ro: { 'x.other': 'altele {count}' }, en: {} };
    expect(translate('ro', 'x', { count: 1 }, catalogs)).toBe('altele 1');
  });

  it('formats the count inside the template', () => {
    expect(translate('ro', 'count.stars', { count: 1500 }, fixtures)).toBe('Ai 1.500 stele.');
  });

  it('a string borrowed from RO is pluralised with RO rules, not the EN rules of the requested locale', () => {
    // EN puts 2 and 0 in "other"; RO puts them in "few". The RO text is shown, so its "few" form must win.
    const catalogs: Catalogs = {
      ro: { 'stuff.one': 'unu {count}', 'stuff.few': 'câteva {count}', 'stuff.other': 'multe {count}' },
      en: {},
    };
    expect(translate('en', 'stuff', { count: 1 }, catalogs)).toBe('unu 1');
    expect(translate('en', 'stuff', { count: 2 }, catalogs)).toBe('câteva 2');
    expect(translate('en', 'stuff', { count: 0 }, catalogs)).toBe('câteva 0');
    expect(translate('en', 'stuff', { count: 20 }, catalogs)).toBe('multe 20');
  });

  it('an EN string still uses EN rules when EN has the key', () => {
    const catalogs: Catalogs = {
      ro: { 'stuff.few': 'câteva {count}', 'stuff.other': 'multe {count}' },
      en: { 'stuff.one': '{count} thing', 'stuff.other': '{count} things' },
    };
    expect(translate('en', 'stuff', { count: 2 }, catalogs)).toBe('2 things');
  });
});

describe('formatters at boundaries', () => {
  it('formatNumber groups thousands and keeps up to 3 decimals', () => {
    expect(formatNumber(999, {}, 'ro')).toBe('999');
    expect(formatNumber(1000, {}, 'ro')).toBe('1.000');
    expect(formatNumber(1234.5, {}, 'ro')).toBe('1.234,5');
    expect(formatNumber(1234.5, {}, 'en')).toBe('1,234.5');
    expect(formatNumber(-1234567, {}, 'ro')).toBe('-1.234.567');
    expect(formatNumber(-0.0001, {}, 'en')).toBe('0');
  });

  it('formatMoney uses $ before the amount', () => {
    expect(formatMoney(0, 'ro')).toBe('$0');
    expect(formatMoney(1234, 'ro')).toBe('$1.234');
    expect(formatMoney(1234, 'en')).toBe('$1,234');
    expect(formatMoney(1234.5, 'ro')).toBe('$1.234,5');
    expect(formatMoney(-5, 'en')).toBe('-$5');
  });

  it('formatFlops picks the SI prefix at 1000 and rounds up across it', () => {
    expect(formatFlops(0, 'ro')).toBe('0 FLOPS');
    expect(formatFlops(999, 'en')).toBe('999 FLOPS');
    expect(formatFlops(0.5, 'ro')).toBe('0,5 FLOPS');
    expect(formatFlops(1000, 'ro')).toBe('1 kFLOPS');
    expect(formatFlops(12500, 'ro')).toBe('12,5 kFLOPS');
    expect(formatFlops(12500, 'en')).toBe('12.5 kFLOPS');
    expect(formatFlops(999_960, 'ro')).toBe('1 MFLOPS');
    expect(formatFlops(999_960, 'en')).toBe('1 MFLOPS');
    expect(formatFlops(1e15, 'en')).toBe('1 PFLOPS');
    expect(formatFlops(1e18, 'en')).toBe('1 EFLOPS');
    expect(formatFlops(1e21, 'en')).toBe('1,000 EFLOPS');
    expect(formatFlops(1e21, 'ro')).toBe('1.000 EFLOPS');
  });

  it('formatPower uses W, kW, MW, GW', () => {
    expect(formatPower(999, 'en')).toBe('999 W');
    expect(formatPower(1500, 'ro')).toBe('1,5 kW');
    expect(formatPower(-2500, 'en')).toBe('-2.5 kW');
    expect(formatPower(1e6, 'en')).toBe('1 MW');
    expect(formatPower(1e9, 'en')).toBe('1 GW');
    expect(formatPower(1e12, 'en')).toBe('1,000 GW');
  });

  it('formatTemp shows one decimal at most and no sign for zero', () => {
    expect(formatTemp(74, 'ro')).toBe('74 °C');
    expect(formatTemp(74.56, 'ro')).toBe('74,6 °C');
    expect(formatTemp(-196, 'en')).toBe('-196 °C');
    expect(formatTemp(-0.04, 'en')).toBe('0 °C');
  });

  it('formatDate gives month and year from the day of the year', () => {
    expect(formatDate(1949, 60, 'ro')).toBe('mar. 1949');
    expect(formatDate(1949, 60, 'en')).toBe('Mar 1949');
    expect(formatDate(1949, 1, 'en')).toBe('Jan 1949');
    expect(formatDate(1949, 365, 'en')).toBe('Dec 1949');
    expect(formatDate(2000, 366, 'en')).toBe('Dec 2000');
  });

  it('formatDate uses a fixed 365-day year: no leap day shifts the months', () => {
    // A leap year would put day 60 on Feb 29 (still February) and day 61 on March; the fixed calendar keeps March at 60.
    expect(formatDate(2000, 59, 'en')).toBe('Feb 2000');
    expect(formatDate(2000, 60, 'en')).toBe('Mar 2000');
    expect(formatDate(2024, 60, 'en')).toBe('Mar 2024');
    expect(formatDate(2000, 365, 'en')).toBe('Dec 2000');
  });

  it('formatDate: month boundaries and days outside the year', () => {
    expect(formatDate(1949, 31, 'en')).toBe('Jan 1949');
    expect(formatDate(1949, 32, 'en')).toBe('Feb 1949');
    expect(formatDate(1949, 335, 'en')).toBe('Dec 1949');
    expect(formatDate(1949, 0, 'en')).toBe('Jan 1949');
    expect(formatDate(1949, 60.9, 'en')).toBe('Mar 1949');
  });
});

describe('missing keys', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns the key itself and warns once per key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const missing = 'test.unknown.key' as MessageKey;

    expect(t(missing)).toBe('test.unknown.key');
    expect(t(missing)).toBe('test.unknown.key');

    expect(import.meta.env.DEV).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('test.unknown.key');
  });

  it('uses the Romanian text when EN has no entry', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(translate('en', 'only.ro', {}, fixtures)).toBe('Doar în română');
    expect(warn).not.toHaveBeenCalled();
  });

  it('reports EN keys that lag behind RO as a warning list, not a failure', () => {
    const roKeys = Object.keys(ro) as TranslationKey[];
    const missingInEn = roKeys.filter((key) => en[key] === undefined);
    if (missingInEn.length > 0) {
      console.warn('[i18n] keys missing in en.ts (Romanian text is shown):', missingInEn);
    }
    const extraInEn = Object.keys(en).filter((key) => !Object.hasOwn(ro, key));
    expect(extraInEn).toEqual([]);
  });
});

describe('locale state', () => {
  beforeEach(() => {
    setLocale('ro');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
    setLocale('ro');
  });

  function fakeStorage(initial: Record<string, string> = {}) {
    const data = new Map<string, string>(Object.entries(initial));
    return {
      data,
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
    };
  }

  it('switches locale, persists it and notifies once per real change', () => {
    const storage = fakeStorage();
    vi.stubGlobal('localStorage', storage);
    const listener = vi.fn();
    const unsubscribe = subscribeLocale(listener);

    setLocale('en');
    expect(getLocale()).toBe('en');
    expect(storage.data.get('overclock.locale')).toBe('en');
    expect(listener).toHaveBeenCalledTimes(1);

    setLocale('en');
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    setLocale('ro');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getLocale()).toBe('ro');
  });

  it('rejects an unknown locale', () => {
    expect(() => setLocale('fr' as Locale)).toThrow(RangeError);
    expect(getLocale()).toBe('ro');
  });

  it('reads the stored locale on load and defaults to ro for invalid values', async () => {
    vi.stubGlobal('localStorage', fakeStorage({ 'overclock.locale': 'en' }));
    vi.resetModules();
    const fromStorage = await import('./locale');
    expect(fromStorage.getLocale()).toBe('en');

    vi.stubGlobal('localStorage', fakeStorage({ 'overclock.locale': 'fr' }));
    vi.resetModules();
    const invalid = await import('./locale');
    expect(invalid.getLocale()).toBe('ro');
  });

  it('defaults to ro when storage throws', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    vi.resetModules();
    const blocked = await import('./locale');
    expect(blocked.getLocale()).toBe('ro');
    expect(() => blocked.setLocale('en')).not.toThrow();
    expect(blocked.getLocale()).toBe('en');
  });

  it('t() follows the active locale', () => {
    expect(t('app.header')).toBe('OVERCLOCK v2');
    setLocale('en');
    expect(t('app.header')).toBe('OVERCLOCK v2');
    expect(formatNumber(1234)).toBe('1,234');
    setLocale('ro');
    expect(formatNumber(1234)).toBe('1.234');
  });
});

it('no string lost its diacritics to a wrong file encoding', () => {
  const damaged = [...Object.values(ro), ...Object.values(en)].filter((text) => /\p{L}\?\p{L}|(^|\s)\?\p{L}|\uFFFD|[\u00C2-\u00C5\u00C8\u00CE\u00CF][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013-\u2122]|\u00E2[\u20AC\u2030\u2020]/u.test(text));
  expect(damaged).toEqual([]);
});
