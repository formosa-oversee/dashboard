import {translateTemplate} from './locale-templates';
import chineseSourceTitles from './zh-source-text.json';
export const languages = {
  'zh-Hant':'繁體中文', ja:'日本語', en:'English', id:'Bahasa Indonesia', vi:'Tiếng Việt', th:'ไทย',
};
const labels = { 'zh-Hant':'語言', ja:'言語', en:'Language', id:'Bahasa', vi:'Ngôn ngữ', th:'ภาษา' };
export const languageLabel=code=>labels[code] || labels['zh-Hant'];
const han=/[\u3400-\u9fff]/;
let active='zh-Hant', messages=chineseSourceTitles, fragments=new Map();
const cache=new Map();
export const currentLocale=()=>active;
export function isLanguage(code){return Object.hasOwn(languages,code);}
export async function loadLanguage(code) {
  if(code==='zh-Hant') return chineseSourceTitles;
  if(!isLanguage(code)) throw new Error('Unknown language');
  if(!cache.has(code)){
    const build=window.__NEXT_DATA__?.buildId || '';
    const pending=fetch('/locales/'+code+'.json?v='+encodeURIComponent(build)).then(r=>{
      if(!r.ok) throw new Error('Language file unavailable');
      return r.json();
    }).catch(e=>{cache.delete(code);throw e;});
    cache.set(code,pending);
  }
  return cache.get(code);
}
export function activateLanguage(code,dict) {
  active=code;messages=dict;fragments=new Map();
  for(const key of Object.keys(dict)){
    if(!han.test(key) || key.length>160) continue;
    const first=key[0];
    if(!fragments.has(first)) fragments.set(first,[]);
    fragments.get(first).push(key);
  }
  for(const entries of fragments.values()) entries.sort((a,b)=>b.length-a.length);
}
export function translate(value) {
  if(typeof value!=='string') return value;
  const key=value.trim();
  if(Object.hasOwn(messages,key)) return value.replace(key,()=>messages[key]);
  if(active==='zh-Hant' || !han.test(key)) return value;
  const formatted=translateTemplate(key,active);
  if(formatted) return value.replace(key,()=>formatted);
  // Runtime labels combine numbers, company names and record types. Keep their values intact.
  const parts=[];
  let i=0;
  while(i<key.length){
    const word=fragments.get(key[i])?.find(w=>key.startsWith(w,i));
    if(word){
      const text=messages[word];
      if(parts.length && /[\p{Letter}\p{Number}]$/u.test(parts.at(-1)) && /^[\p{Letter}\p{Number}]/u.test(text) && active!=='ja' && active!=='th') parts.push(' ');
      parts.push(text);i+=word.length;
    } else {parts.push(key[i]);i++;}
  }
  return value.replace(key,()=>parts.join(''));
}
export function localizedHref(href) {
  if(active==='zh-Hant') return href;
  if(typeof href==='object' && href?.pathname?.startsWith('/') && !href.query?.lang) return {...href,query:{...href.query,lang:active}};
  if(typeof href!=='string' || !/^\/(?!\/)/.test(href) || /\.[a-z0-9]+(?:[?#]|$)/i.test(href)) return href;
  const url=new URL(href,'https://formosa.invalid');
  if(!url.searchParams.has('lang')) url.searchParams.set('lang',active);
  return url.pathname+url.search+url.hash;
}

// Translate at render time, before React creates the element. Form values, IDs, source URLs,
// and data used for matching remain canonical. The static export is always Traditional Chinese.
export function localizedProps(type,props) {
  if(!props || props.translate==='no' || (type==='option' && props.lang) || ['script','style','textarea','code'].includes(type)) return props;
  const result={...props};
  if(type==='option' && props.value===undefined && typeof props.children==='string') result.value=props.children;
  const text=child=>typeof child==='string' ? translate(child) : child;
  result.children=Array.isArray(props.children) ? props.children.map(text) : text(props.children);
  if(active!=='zh-Hant' && Array.isArray(props.children) && props.children.every(c=>typeof c==='string' || typeof c==='number')){
    const joined=props.children.join('');
    result.children=translateTemplate(joined.trim(),active) || (Object.hasOwn(messages,joined.trim()) ? translate(joined) : result.children);
  }
  if(type==='title' && Array.isArray(props.children)) {
    const heading=props.children.join('');
    const separator=active==='zh-Hant' ? '｜' : ' | ';
    result.children=heading.split('｜').map(translate).join(separator);
  }
  if(props.children===undefined) delete result.children;
  for(const field of ['aria-label','aria-description','aria-valuetext','alt','title','placeholder','data-label']){
    if(typeof props[field]==='string') result[field]=translate(props[field]);
  }
  if(type==='meta' && typeof props.content==='string') result.content=translate(props.content);
  if(typeof props.lang==='string' && props.lang.startsWith('zh')) result.lang=active;
  if(props.href) result.href=localizedHref(props.href);
  return result;
}
