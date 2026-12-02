import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FiArrowRight, FiChevronDown, FiSearch } from 'react-icons/fi';
import { useEdition } from '../lib/edition';
import { EVENT_STATUSES, EVENT_TYPES } from '../lib/news-labels';
import { resultsPath, searchDirectory } from '../lib/home-discovery';
import { withOrigin } from '../lib/record-navigation';
import FilterSelect from './FilterSelect';
import css from '../styles/Discovery.module.css';

const PAGE_SIZE = 10;
const LABEL = { event: '事件', company: '企業', all: '全部' };
const stringParam = value => typeof value === 'string' ? value : '';

function Result({ hit, resultsUrl }) {
  const { item } = hit;
  const company = hit.kind === 'company';
  const anchor = 'result-' + hit.kind + '-' + item.id;
  const from = resultsUrl + '#' + anchor;
  const href = withOrigin((company ? '/companies/' : '/events/') + item.id, from);
  const title = company ? item.aliases[0] || item.name : item.title;
  return <li className={css.row}>
    <div className={css.rowSide}>{company ? <><span>{item.companyCode}</span>{item.industry}</> :
      <><span>{item.period}</span>{item.countries.join('、')}</>}</div>
    <div className={css.rowBody}>
      <h3><Link tabIndex={0} id={anchor} href={href} prefetch={false}>{title}</Link></h3>
      {company ? <>
        {title !== item.name && <p>{item.name}</p>}
        {hit.relatedEvent && <p>相關事件 · {hit.relatedEvent}</p>}
        <div className={css.recordLinks} aria-label="企業全部紀錄">
          {[[item.newsCount, '件環境事件', 'news'], [item.enforcementCount, '筆罰款', 'enforcement'], [item.facilityCount, '座美國廠區', 'facilities']]
            .filter(([count]) => count > 0).map(([count, label, hash]) =>
              <Link tabIndex={0} href={href + '#' + hash} key={hash} prefetch={false}>{count} {label}</Link>)}
        </div>
        {!item.inEpaData && <p>本站美國 EPA 資料未涵蓋這家公司</p>}
      </> : <>
        <p>{[EVENT_TYPES[item.type]?.label, EVENT_STATUSES[item.status]?.label, ...item.owners].filter(Boolean).join(' · ')}</p>
        {item.sourceCount > 0 && <Link tabIndex={0} className={css.evidence} href={href + '#sources'} prefetch={false}
          aria-label={title + '，查閱 ' + item.sourceCount + ' 筆來源'}>查閱 {item.sourceCount} 筆來源</Link>}
      </>}
    </div>
  </li>;
}

export default function HomeDiscovery({ companies, events }) {
  const router = useRouter();
  const edition = useEdition();
  const input = useRef(null);
  const resultHeading = useRef(null);
  const pendingSearch = useRef(null);
  const [showFilters, setShowFilters] = useState(null);
  const state = {
    q: stringParam(router.query.q).trim(), view: stringParam(router.query.view),
    country: stringParam(router.query.country), type: stringParam(router.query.type),
    page: Math.max(1, parseInt(router.query.page, 10) || 1),
  };
  const hits = useMemo(() => searchDirectory(companies, events, state.q), [companies, events, state.q]);
  const otherKind = edition === 'company' ? 'event' : 'company';
  const preferred = state.q && !hits[edition].length && hits[otherKind].length ? otherKind : edition;
  const hasView = Object.hasOwn(LABEL, state.view) && (state.view !== 'all' || Boolean(state.q));
  const kind = hasView ? state.view : (state.country || state.type ? 'event' : preferred);
  const exactCompanies = hits.company.filter(hit => hit.exactMatch);
  const directCompany = kind === 'event' && exactCompanies.length === 1 ? exactCompanies[0].item : null;
  const countries = useMemo(() => [...new Set(events.flatMap(event => event.countries))].sort((a,b) => a.localeCompare(b,'zh-Hant')), [events]);
  const eventRows = hits.event.filter(({item}) => (!state.country || item.countries.includes(state.country)) && (!state.type || item.type === state.type));
  const activeFilterCount = Number(Boolean(state.country)) + Number(Boolean(state.type));
  const filtersOpen = showFilters ?? activeFilterCount > 0;
  const rows = (kind === 'event' ? eventRows : kind === 'company' ? hits.company : [...hits.company, ...eventRows]).slice()
    .sort((a,b) => b.score - a.score || (a.kind !== b.kind ? a.kind === edition ? -1 : 1 :
      a.kind === 'event' ? b.item.date.localeCompare(a.item.date) : a.item.companyCode.localeCompare(b.item.companyCode)));
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const page = Math.min(state.page, pages || 1);
  const resultsUrl = resultsPath({...state, page, view: kind});
  const from = resultsUrl + '#company-shortcut';
  useEffect(() => {
    if (!router.isReady) return;
    const anchor = window.location.hash.slice(1);
    if (!(anchor.startsWith('result-') || anchor === 'company-shortcut')) return;
    const frame = requestAnimationFrame(() => {
      const link = document.getElementById(anchor);
      if (link) {
        link.focus({preventScroll:true});
        link.scrollIntoView({block:'center', behavior:'instant'});
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [router.isReady, router.asPath]);
  function path(change) { return resultsPath({...state, page:1, ...change}); }
  function update(change) { return router.push(path(change), undefined, { shallow:true, scroll:false }); }
  function newQueryPath(q) {
    const view = state.view === 'all' && !q ? '' : state.view;
    return resultsPath({...state, page:1, q, view: Object.hasOwn(LABEL, view) ? view : ''});
  }
  const recovery = [];
  if (!rows.length && activeFilterCount && hits.event.length) {
    const withoutCountry = hits.event.filter(({item}) => !state.type || item.type === state.type);
    const withoutType = hits.event.filter(({item}) => !state.country || item.countries.includes(state.country));
    if (state.country && withoutCountry.length) recovery.push(['清除地區篩選', {country:''}, withoutCountry.length]);
    if (state.type && withoutType.length) recovery.push(['清除類型篩選', {type:''}, withoutType.length]);
    if (!recovery.length) recovery.push(['清除兩個篩選', {country:'', type:''}, hits.event.length]);
  }
  useEffect(() => {
    if (document.activeElement !== input.current && input.current) input.current.value = state.q;
  }, [state.q]);
  useEffect(() => {
    function restoreInput() {
      clearTimeout(pendingSearch.current);
      if (input.current) input.current.value = new URLSearchParams(window.location.search).get('q') || '';
    }
    window.addEventListener('popstate', restoreInput);
    return () => {
      clearTimeout(pendingSearch.current);
      window.removeEventListener('popstate', restoreInput);
    };
  }, []);
  function previewQuery() {
    clearTimeout(pendingSearch.current);
    pendingSearch.current = setTimeout(() => {
      const q = input.current?.value.trim();
      if (q !== undefined && q !== state.q) {
        router.replace(newQueryPath(q), undefined, {shallow:true, scroll:false});
      }
    }, 260);
  }
  function submit(e) {
    e.preventDefault();
    clearTimeout(pendingSearch.current);
    router.push(newQueryPath(input.current.value.trim()), undefined, {shallow:true, scroll:false})
      .then(() => resultHeading.current?.focus({preventScroll:true}));
  }

  return <div className={css.directory}>
    <header className={css.intro}>
      <h1>{state.q ? '查詢結果' : '查詢紀錄'}</h1>
      <form action="/search" role="search" onSubmit={submit} className={css.search}>
        <FiSearch aria-hidden="true" />
        <input ref={input} onCompositionStart={() => clearTimeout(pendingSearch.current)}
          onCompositionEnd={previewQuery} onChange={e => { if (!e.nativeEvent.isComposing) previewQuery(); }} name="q" type="search" defaultValue={state.q}
          aria-label="搜尋公司、股票代號、事件或地點" placeholder="搜尋公司、股票代號、事件或地點" />
        <button type="submit">搜尋</button>
      </form>
    </header>
    <div className={css.body}>
      <nav className={css.tabs} aria-label="結果類別">
        {[edition,otherKind,...(state.q ? ['all'] : [])].map(value =>
          <Link key={value} href={path(value === kind ? {view:value} : {view:value,country:'',type:''})} shallow scroll={false}
            aria-current={kind === value ? 'page' : undefined}>{LABEL[value]} <span>{value === 'all' ? hits.event.length + hits.company.length : hits[value].length}</span></Link>)}
      </nav>
      {directCompany && <Link id="company-shortcut" className={css.companyShortcut} href={withOrigin('/companies/' + directCompany.id, from)} prefetch={false}>
        查看{directCompany.aliases[0] || directCompany.name}（{directCompany.companyCode}）的公司紀錄 <FiArrowRight aria-hidden="true" />
      </Link>}
      <div id="results" className={css.resultHead}>
        <h2 ref={resultHeading} tabIndex={-1} aria-live="polite">{state.q && <>「{state.q}」 · </>}{rows.length} {kind === 'event' ? '件事件' : kind === 'company' ? '家企業' : '筆結果'}</h2>
        {kind === 'event' ? <button type="button" className={css.filterToggle} aria-expanded={filtersOpen}
          aria-controls="event-filters" onClick={() => setShowFilters(!filtersOpen)}>
          篩選事件{activeFilterCount > 0 && '（' + activeFilterCount + '）'} <FiChevronDown aria-hidden="true" />
        </button> : <span>{state.q ? '依關聯程度' : '依股票代號'}</span>}
      </div>
      {kind === 'event' && <div className={css.filters} id="event-filters" hidden={!filtersOpen} onFocus={() => setShowFilters(true)}>
        <label>地區<FilterSelect value={state.country} onChange={e=>update({view:kind,country:e.target.value})}>
          <option value="">全部地區</option>{countries.map(v=><option key={v}>{v}</option>)}</FilterSelect></label>
        <label>事件類型<FilterSelect value={state.type} onChange={e=>update({view:kind,type:e.target.value})}>
          <option value="">全部類型</option>{Object.entries(EVENT_TYPES).map(([v,s])=><option key={v} value={v}>{s.label}</option>)}</FilterSelect></label>
        {(state.country || state.type) && <Link href={path({country:'',type:''})} shallow scroll={false}>清除篩選</Link>}
        <span>{state.q ? '依關聯程度排列' : '依事件日期由近到遠排列'}</span>
      </div>}
      <ul className={css.list}>{rows.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE).map(hit=><Result key={hit.kind + hit.item.id} hit={hit} resultsUrl={resultsUrl}/>)}</ul>
      {!rows.length && <div className={css.empty}>
        {recovery.length ? <><h3>目前的篩選條件沒有符合的事件</h3>
          {recovery.map(([label, changes, count]) => <p key={label}><Link href={path(changes)} shallow scroll={false}>{label}，查看 {count} 件事件 <FiArrowRight /></Link></p>)}</> :
          <><h3>目前收錄的資料沒有符合項目</h3><p>可以改用地名、公司簡稱或股票代號再查一次。</p><Link href="/search">瀏覽全部紀錄 <FiArrowRight /></Link></>}
      </div>}
      {pages > 1 && <nav className={css.paging} aria-label="結果分頁">
        {page > 1 && <Link href={path({view:kind,page:page-1})+'#results'}>上一頁</Link>}
        <span>第 {page} 頁／共 {pages} 頁</span>
        {page < pages && <Link href={path({view:kind,page:page+1})+'#results'}>下一頁</Link>}
      </nav>}
    </div>
  </div>;
}
