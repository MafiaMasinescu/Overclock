import { useEffect, useRef } from 'react';
import { GridView } from '../render/GridView';

/** Mounts the Pixi grid into a div and tears it down on unmount. */
export function GridPanel() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    const view = new GridView(host);
    view.init().catch((error: unknown) => {
      console.error('GridView failed to initialise', error);
    });
    return () => {
      view.destroy();
    };
  }, []);

  return <div ref={hostRef} className="grid-panel" />;
}
