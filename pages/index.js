import { useEffect } from 'react';
import { useRouter } from 'next/router';
import FieldLanding from '../components/FieldLanding';

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    const url = new URL(window.location.href);
    if (['q', 'view', 'country', 'type', 'page'].some(key => url.searchParams.has(key)) || url.hash === '#results') {
      router.replace('/search' + url.search + url.hash);
    }
  }, [router]);
  return <FieldLanding />;
}
