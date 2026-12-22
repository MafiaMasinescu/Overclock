import { useEffect, useState } from 'react';
import type { Session } from '../ui/session';
import { DevPanel } from './DevPanel';

/** The developer panel: hidden until Ctrl+Shift+D, or open from the start with ?dev=1. */
export function DevMode({ session }: { session: Session }) {
  const [open, setOpen] = useState(() => new URLSearchParams(window.location.search).get('dev') === '1');

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (!event.ctrlKey || !event.shiftKey || event.code !== 'KeyD') return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    window.addEventListener('keydown', toggle);
    return () => window.removeEventListener('keydown', toggle);
  }, []);

  return open ? <DevPanel session={session} /> : null;
}
