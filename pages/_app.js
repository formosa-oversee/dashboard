import { ChakraProvider } from '@chakra-ui/react';
import theme from '../lib/theme';
import Head from 'next/head';
import '../styles/globals.css';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { currentLocale, setBrowserDictionary } from '../lib/language';
import { defaultLanguage, isLanguage, languageOfPath, localizedPath } from '../lib/locale-path';
import { LanguageContext } from '../components/LanguageMenu';

function languageUrl(code) {
  const url = new URL(location.href);
  url.pathname = localizedPath(url.pathname, code);
  url.searchParams.delete('lang');
  return url;
}

function rememberLanguage(code) {
  try { localStorage.setItem('formosa-language', code); } catch {}
}

function MyApp({ Component, pageProps }) {
  const router = useRouter();
  const [code, setCode] = useState(currentLocale);

  useEffect(() => {
    // Pages serves the same static 404.html for every missing URL. Keep the
    // original address and HTTP status while showing recovery links in its language.
    if (router.pathname !== '/404') return;
    const requested = languageOfPath(location.pathname);
    if (requested === code || requested === defaultLanguage) return;
    const controller = new AbortController();
    fetch('/locales/' + requested + '.json', { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(dictionary => {
        if (!dictionary || controller.signal.aborted) return;
        setBrowserDictionary(requested, dictionary);
        document.documentElement.lang = requested;
        setCode(requested);
      })
      .catch(() => {}); // The original error page remains usable offline.
    return () => controller.abort();
  }, [router.pathname, code]);

  function choose(next) {
    if (!isLanguage(next)) return;
    rememberLanguage(next);
    if (next !== code) location.assign(languageUrl(next));
  }

  useEffect(() => {
    // Old shared URLs still resolve with their selected language, filters and anchor.
    const previous = new URLSearchParams(location.search).get('lang');
    if (isLanguage(previous)) {
      rememberLanguage(previous);
      location.replace(languageUrl(previous));
      return;
    }
    // A returning visitor can reopen the bare landing page in their chosen language.
    // An explicit article or locale path always opens the edition in its own URL.
    if (location.pathname === '/' && !location.search && !location.hash) {
      let saved;
      try { saved = localStorage.getItem('formosa-language'); } catch {}
      if (isLanguage(saved) && saved !== defaultLanguage) {
        location.replace(languageUrl(saved));
        return;
      }
    }
    let redirect;
    try {
      redirect = sessionStorage.redirect;
      delete sessionStorage.redirect;
    } catch {}
    if (redirect && redirect !== location.href) router.replace(redirect);
  }, [router.asPath]);

  return (
    <ChakraProvider theme={theme}>
      <Head>
        <link rel="icon" type="image/svg+xml" href="/brand-mark.svg" />
        <script dangerouslySetInnerHTML={{
          __html: `
            (function() {
              var redirect = window.location.search.match(/\\?\\/(.*)/);
              if (redirect && redirect.length > 1) {
                var path = redirect[1];
                history.replaceState(null, null, '/' + path);
                sessionStorage.redirect = '/' + path;
              }
            })();
          `
        }} />
      </Head>
      <LanguageContext.Provider value={{code,choose}}>
        <Component {...pageProps} />
      </LanguageContext.Provider>
    </ChakraProvider>
  );
}

export default MyApp;
