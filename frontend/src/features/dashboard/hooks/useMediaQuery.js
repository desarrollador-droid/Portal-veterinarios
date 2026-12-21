import { useEffect, useState } from 'react';

/** true mientras la media query se cumpla (se actualiza al redimensionar) */
export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** Escritorio: desde 1024 px (breakpoint lg de Tailwind) */
export const useIsDesktop = () => useMediaQuery('(min-width: 1024px)');
