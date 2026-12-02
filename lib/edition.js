import { useRouter } from 'next/router';

export function editionLink(path, edition) {
  const url = new URL(path, 'https://formosa.invalid');
  url.searchParams.set('edition', edition);
  return url.pathname + url.search + url.hash;
}

// Alternate layouts are accessible at explicit review URLs. Ordinary links and
// shared bookmarks always open the selected, event-first public layout.
export function useEdition() {
  const { query } = useRouter();
  return query.edition === 'company' ? 'company' : 'event';
}
