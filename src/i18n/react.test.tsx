import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { formatNumber } from './format';
import { setLocale } from './locale';
import { useLocale, useT } from './react';

function Probe() {
  const locale = useLocale();
  const t = useT();
  return <p>{`${locale}|${t('app.header')}|${formatNumber(1234)}`}</p>;
}

describe('useT / useLocale', () => {
  afterEach(() => {
    setLocale('ro');
  });

  it('renders with the current locale', () => {
    setLocale('ro');
    expect(renderToString(<Probe />)).toContain('ro|OVERCLOCK v2|1.234');

    setLocale('en');
    expect(renderToString(<Probe />)).toContain('en|OVERCLOCK v2|1,234');
  });
});
