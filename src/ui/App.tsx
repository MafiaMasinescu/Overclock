import { t } from '../i18n';
import { GridPanel } from './GridPanel';

export function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>{t('app.header')}</h1>
      </header>
      <main className="app-main">
        <GridPanel />
      </main>
    </div>
  );
}
