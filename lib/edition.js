import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/router';

const Edition = createContext('event');
const KEY = 'formosa-reading-edition';

export function editionLink(path, edition) {
  const url = new URL(path, 'https://formosa.invalid');
  url.searchParams.set('edition', edition);
  return url.pathname + url.search + url.hash;
}

export function EditionProvider({ children }) {
  const router = useRouter();
  const [edition, setEdition] = useState('event');
  useEffect(() => {
    function sync() {
      const requested = new URLSearchParams(window.location.search).get('edition');
      if (requested === 'company' || requested === 'event') {
        setEdition(requested);
        try { sessionStorage.setItem(KEY, requested); } catch {}
      } else {
        try { setEdition(sessionStorage.getItem(KEY) === 'company' ? 'company' : 'event'); } catch {}
      }
    }
    sync();
    router.events.on('routeChangeComplete', sync);
    return () => router.events.off('routeChangeComplete', sync);
  }, [router.events]);
  return <Edition.Provider value={edition}>{children}</Edition.Provider>;
}

export function useEdition() {
  return useContext(Edition);
}
