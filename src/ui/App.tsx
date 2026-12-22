import { useEffect } from 'react';
import { DevMode } from '../dev/DevMode';
import { t } from '../i18n';
import { GridPanel } from './GridPanel';
import type { LoadNotice, Session } from './session';

const NOTICES = { 'new-game': 'save.notice.newGame', skipped: 'save.notice.skipped' } as const satisfies Record<LoadNotice, string>;

export function App({ session }: { session: Session }) {
  useEffect(() => session.start(), [session]);

  return (
    <div className="app">
      <header className="app-header">
        <h1>{t('app.header')}</h1>
        {session.loadNotice && <p role="status">{t(NOTICES[session.loadNotice])}</p>}
      </header>
      <main className="app-main">
        <GridPanel />
      </main>
      <DevMode session={session} />
    </div>
  );
}
