# src/i18n

Dependency-free i18n. Romanian (`ro.ts`) is the source of truth; `en.ts` is `Partial` and falls back to RO.

- `t(key, params?)`: `{name}` interpolation; number params are formatted per locale. Plurals: write `key.one`, `key.few`, `key.other` and call `t('key', { count })` (Intl.PluralRules). Unknown key returns the key and warns once (dev only).
- `getLocale()`, `setLocale('ro' | 'en')`: persisted in localStorage `overclock.locale`, default `ro`.
- `useT()`, `useLocale()` (`react.ts`): re-render on locale change.
- Formatters (`format.ts`): `formatMoney`, `formatNumber`, `formatFlops`, `formatPower`, `formatTemp`, `formatDate(year, dayOfYear)`.
- Keys missing from `en.ts` are listed by `i18n.test.ts` as a warning, not a failure.
