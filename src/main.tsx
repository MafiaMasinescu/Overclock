import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createLocalStorageStore } from './persistence/store';
import { App } from './ui/App';
import { createSession } from './ui/session';
import './ui/styles.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Missing #root element in index.html');
}

// Outside React, so StrictMode cannot create a second game.
const session = createSession(createLocalStorageStore());

createRoot(container).render(
  <StrictMode>
    <App session={session} />
  </StrictMode>,
);
