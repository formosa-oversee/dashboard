import {basePathname} from './locale-path';
import {localizedHref} from './language';
// Only in-product paths with a meaningful return destination can appear in a breadcrumb.
export function recordOrigin(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\s]/.test(value)) return null;
  const url = new URL(value, 'https://return.invalid');
  if (url.origin !== 'https://return.invalid') return null;
  url.pathname = basePathname(url.pathname);
  url.searchParams.delete('lang');
  let label;
  if (url.pathname === '/' && url.searchParams.has('scene')) label = '返回首頁現場';
  else if (url.pathname === '/' || url.pathname === '/search') {
    url.pathname = '/search';
    label = '返回查詢結果';
    if (!url.hash) url.hash = 'results';
  } else if (url.pathname === '/read') { url.pathname = '/'; label = '返回首頁'; }
  else if (url.pathname === '/map') label = '返回污染地圖';
  else if (/^\/places(?:\/[\w-]+)?$/.test(url.pathname)) label = '返回地點清單';
  else if (url.pathname === '/companies') label = '返回企業列表';
  else if (/^\/companies\/tw-[\w-]+\/facilities\/[\w-]+$/.test(url.pathname)) label = '返回廠區紀錄';
  else if (/^\/companies\/tw-[\w-]+$/.test(url.pathname)) label = '返回公司紀錄';
  else if (url.pathname === '/reports' || /^\/reports\/[\w-]+$/.test(url.pathname)) label = '返回專題報導';
  else if (/^\/events\/[\w-]+$/.test(url.pathname)) label = '返回事件紀錄';
  else return null;
  return { label, path: url.pathname, href: url.pathname + url.search + url.hash };
}

export function withOrigin(path, origin, anchor = '') {
  const url = new URL(path, 'https://return.invalid');
  if (origin) url.searchParams.set('from', origin);
  if (anchor) url.hash = anchor;
  return localizedHref(url.pathname + url.search + url.hash);
}

export function nextRecord(path, current, origin, anchor = '') {
  if (origin?.path === path.split(/[?#]/)[0]) return withOrigin(origin.href, null, anchor);
  const parent = origin && (['/', '/search', '/map', '/companies', '/reports'].includes(origin.path) || origin.path.startsWith('/places')) ? origin.href : null;
  return withOrigin(path, withOrigin(current, parent), anchor);
}
