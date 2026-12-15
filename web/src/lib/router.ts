import { useEffect, useState } from 'react';

/** Tiny hash router: #/, #/setup, #/live/<id>, #/report/<id>, #/sessions, #/how, #/impact, #/progress, #/practice, #/privacy, #/drill/<id>/<line>, #/compare/<id>/<id>, #/agent, #/training, #/ask */
export function useRoute(initialHash?: string) {
  const [hash, setHash] = useState(() => initialHash ?? (typeof location !== 'undefined' ? location.hash : '') ?? '#/');
  useEffect(() => {
    const on = () => { setHash(location.hash || '#/'); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const parts = (hash || '#/').replace(/^#\/?/, '').split('/');
  return { page: parts[0] || 'home', id: parts[1], sub: parts[2] };
}

export const go = (path: string) => { location.hash = path; };
