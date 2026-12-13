import { useEffect, useState } from 'react';

/** Tiny hash router: #/, #/setup, #/live/<id>, #/report/<id>, #/sessions */
export function useRoute() {
  const [hash, setHash] = useState(() => location.hash || '#/');
  useEffect(() => {
    const on = () => { setHash(location.hash || '#/'); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const parts = hash.replace(/^#\/?/, '').split('/');
  return { page: parts[0] || 'home', id: parts[1] };
}

export const go = (path: string) => { location.hash = path; };
