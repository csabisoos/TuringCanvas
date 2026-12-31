import { useSyncExternalStore } from 'react';

export type Route =
  | { view: 'start' }
  | { view: 'file'; id: string }
  | { view: 'pumping'; family: 'regular' | 'context-free' }
  | { view: 'settings' }
  | { view: 'help' };

/** null: the address names no screen. */
export function parseRoute(hash: string): Route | null {
  if (hash.length > 1 && !hash.startsWith('#/')) return null;
  const [view, ...details] = hash.replace(/^#?\/?/, '').split('/');
  if (details.length === 0) {
    if (view === '') return { view: 'start' };
    return view === 'settings' || view === 'help' ? { view } : null;
  }
  const [detail] = details;
  if (details.length > 1 || detail === '') return null;
  if (view === 'pumping' && (detail === 'regular' || detail === 'context-free')) {
    return { view, family: detail };
  }
  if (view !== 'file') return null;
  try {
    return { view, id: decodeURIComponent(detail) };
  } catch {
    return null;
  }
}

export function formatRoute(route: Route): string {
  switch (route.view) {
    case 'start':
      return '#/';
    case 'file':
      return `#/file/${encodeURIComponent(route.id)}`;
    case 'pumping':
      return `#/pumping/${route.family}`;
    default:
      return `#/${route.view}`;
  }
}

/** `replace`: the browser's Back button does not lead to the address before. */
export function navigate(route: Route, options: { replace?: boolean } = {}): void {
  if (options.replace) location.replace(formatRoute(route));
  else location.hash = formatRoute(route);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
  };
}

/** The screen of the address; the start screen if it names none. */
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => location.hash);
  return parseRoute(hash) ?? { view: 'start' };
}
