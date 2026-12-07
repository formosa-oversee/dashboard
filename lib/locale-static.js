import { defaultLanguage, languages } from './locale-path';

// Locale routes use the original page's data loader and only serialize its page props.
export function localizedPaths(getPaths) {
  return async context => {
    const originals = getPaths ? (await getPaths(context)).paths : [{ params: {} }];
    return {
      paths: Object.keys(languages).filter(code => code !== defaultLanguage)
        .flatMap(siteLocale => originals.map(({ params }) => ({ params: { ...params, siteLocale } }))),
      fallback: false,
    };
  };
}
