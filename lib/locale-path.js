export const defaultLanguage = 'zh-Hant';
export const languages = {
  'zh-Hant': '繁體中文', ja: '日本語', en: 'English', id: 'Bahasa Indonesia', vi: 'Tiếng Việt', th: 'ไทย',
};

export function isLanguage(value) {
  return typeof value === 'string' && Object.hasOwn(languages, value);
}

export function languageOfPath(pathname) {
  const segment = pathname.split('/')[1];
  return isLanguage(segment) ? segment : defaultLanguage;
}

export function basePathname(pathname) {
  const first = pathname.split('/')[1];
  if (isLanguage(first) || first === '[siteLocale]') return pathname.slice(first.length + 1) || '/';
  return pathname;
}

// Canonical pages have no suffix; the original, unprefixed URL serves Traditional Chinese.
export function localizedPath(pathname, language) {
  const base = basePathname(pathname);
  return language === defaultLanguage ? base : '/' + language + (base === '/' ? '' : base);
}
