import { useSyncExternalStore } from 'react';

/**
 * Tiny hash router. GitHub Pages serves one index.html for the project, so
 * routes live after the # (e.g. /dear-december/#/owner) and never 404.
 */
export type Route = { name: 'tree' } | { name: 'owner'; section?: string };

function parse(hash: string): Route {
  const path = hash.replace(/^#/, '').replace(/^\/+/, '');
  const [first, second] = path.split('/');
  if (first === 'owner') return { name: 'owner', section: second || undefined };
  return { name: 'tree' };
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '');
  return parse(hash);
}

export function navigate(path: string) {
  const target = `#${path.startsWith('/') ? path : `/${path}`}`;
  if (window.location.hash !== target) window.location.hash = target;
}

export const href = (path: string) => `${import.meta.env.BASE_URL}#${path.startsWith('/') ? path : `/${path}`}`;
