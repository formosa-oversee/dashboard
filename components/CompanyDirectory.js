import { localizedHref, translate } from '../lib/language';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { withOrigin } from '../lib/record-navigation';
import EnforcementSource from './EnforcementSource';
import { formatUSD } from '../lib/enforcement';
import { useEdition } from '../lib/edition';
import FilterSelect from './FilterSelect';
import controls from '../styles/Controls.module.css';
import styles from '../styles/Records.module.css';

const sources = { all: '全部來源', news: '有污染事件', enforcement: '有罰款紀錄', facilities: '有美國 EPA 廠區' };
const sourceField = { news: 'newsCount', enforcement: 'enforcementCount', facilities: 'facilityCount' };
const sortFields = {
  code: [],
  newsCount: ['newsCount','enforcementCount','penaltyTotalUSD','violationCount'],
  enforcementCount: ['enforcementCount','penaltyTotalUSD','newsCount','violationCount'],
};
const normalize = value => String(value || '').normalize('NFKC').replace(/臺/g, '台').toLowerCase().trim();

function CompanyResult({ company, from }) {
  const href = '/companies/' + company.id;
  const name = company.aliases[0] || company.name;
  const evidence = [
    [company.newsCount, '筆污染事件', 'news'],
    [company.enforcementCount, '筆罰款紀錄', 'enforcement'],
    [company.facilityCount, '座美國廠區', 'facilities'],
    [company.violationCount, '筆 EPA 紀錄', 'epa'],
  ].filter(([count]) => count > 0);
  return <li className={styles.row + ' ' + styles.companyRow} id={company.id}>
    <div className={styles.code}>{company.companyCode}
      {company.logoUrl && <img src={company.logoUrl} className={styles.companyLogo} loading="lazy" alt="" />}
    </div>
    <div><h3><Link className={styles.nameLink} href={withOrigin(href, from)}>{name}</Link></h3>
      {name !== company.name && <p className={styles.fine}>{company.name}</p>}
      <p className={styles.fine}>{company.industry}</p>
      {company.englishName && company.englishName !== 'N/A' && <p className={styles.fine} lang="en">{company.englishName}</p>}
    </div>
    <div className={styles.evidence}>{evidence.map(([value, label, anchor]) =>
      <Link className={styles.action} key={anchor} href={withOrigin(href, from, anchor)}>{value} {label}</Link>
    )}{company.enforcementCount > 0 && <small>收錄罰款合計 {formatUSD(company.penaltyTotalUSD)}</small>}
      {company.inEpaData && company.violationCount === 0 && <small>本站收錄 0 筆 EPA 紀錄</small>}
      {!company.inEpaData && <small>美國 EPA 資料未涵蓋</small>}</div>
  </li>;
}

export default function CompanyDirectory({ companies, snapshotDate, compact = false }) {
  const router = useRouter();
  const edition = useEdition();
  const size = compact ? 5 : 20;
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');
  const [sort, setSort] = useState('');
  const [limit, setLimit] = useState(size);
  const resultsHeading = useRef(null);
  const order = sort || (edition === 'company' ? 'code' : 'newsCount');

  useEffect(() => {
    function restore() {
      const p = new URLSearchParams(window.location.search);
      setQuery(p.get('q') || '');
      setSource(Object.hasOwn(sources, p.get('source')) ? p.get('source') : 'all');
      setSort(Object.hasOwn(sortFields,p.get('sort')) ? p.get('sort') : '');
      const n = Number(p.get('show'));
      setLimit(Number.isSafeInteger(n) && n > size ? Math.min(n, companies.length) : size);
    }
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [size, companies.length]);

  function params(q, filter, selectedSort, count) {
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (filter !== 'all') p.set('source', filter);
    if (selectedSort) p.set('sort', selectedSort);
    if (count > size) p.set('show', count);
    return p.size ? '?' + p.toString() : '';
  }
  function update(q, filter, selectedSort, count = size) {
    setQuery(q); setSource(filter); setSort(selectedSort); setLimit(count);
    router.replace(localizedHref('/companies' + params(q, filter, selectedSort, count)), undefined, { shallow: true, scroll: false });
  }
  const term = normalize(query);
  const results = companies.filter(c =>
    (source === 'all' || c[sourceField[source]]) &&
    (!term || [c.name, c.companyCode, c.englishName, c.industry, ...c.aliases, ...c.facilityTerms].some(value => normalize(value).includes(term) || normalize(translate(value)).includes(term)))
  ).sort((a, b) => {
    for (const key of sortFields[order]) {
      const delta = (b[key] || 0) - (a[key] || 0);
      if (delta) return delta;
    }
    return a.companyCode.localeCompare(b.companyCode);
  });
  const directoryPath = '/companies' + params(query, source, sort, limit);
  function submit(e) {
    e.preventDefault();
    if (compact) router.push(localizedHref(directoryPath));
    else resultsHeading.current?.focus();
  }
  return <section className={styles.page}>
    <header className={styles.mast}><div className={styles.mastInner}>
      <h1 className={styles.title}>{compact ? '查一家台灣企業的海外環境紀錄' : '企業名錄'}</h1>
      <p className={styles.meta}>查台灣母公司名下的海外環境事件、罰款與美國廠區。</p>
    </div></header>
    <div className={[styles.inner, styles.content, styles.indexLayout].join(' ')}>
      <form role="search" onSubmit={submit} className={styles.siteFilters}>
        <div><label htmlFor="company-query">公司名稱、股票代號、產業或廠區</label>
          <div className={controls.searchField}><input id="company-query" type="search" placeholder="台積電、2330" value={query} onChange={e => update(e.target.value,source,sort)}/><button type="submit">搜尋</button></div>
        </div>
        <div><label htmlFor="company-source">收錄來源</label><FilterSelect fullWidth id="company-source" value={source} onChange={e => update(query,e.target.value,sort)}>
          {Object.entries(sources).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </FilterSelect></div>
        {snapshotDate && <details className={styles.disclosure}><summary>罰款資料來源</summary><EnforcementSource snapshotDate={snapshotDate}/></details>}
      </form>
      <div className={styles.dataset}>
        <div className={styles.toolbar}><h2 ref={resultsHeading} tabIndex={-1} aria-live="polite">找到 {results.length} 家公司</h2>
          <FilterSelect aria-label="排序" value={order} onChange={e => update(query, source, e.target.value)}>
            <option value="code">依股票代號</option><option value="newsCount">依污染事件數</option><option value="enforcementCount">依罰款紀錄數</option>
          </FilterSelect>
        </div>
        <ul className={styles.rows}>{results.slice(0, limit).map(c => <CompanyResult key={c.id} company={c} from={directoryPath + '#' + c.id} />)}</ul>
        {!results.length && <div className={styles.row}><p>目前收錄的公司中沒有符合條件的結果。</p><button type="button" className={styles.action} onClick={() => update('', 'all', sort)}>清除條件</button></div>}
        {results.length > limit && (compact
          ? <Link className={styles.back} href={directoryPath}>查看全部 {results.length} 家 →</Link>
          : <button type="button" className={styles.back} onClick={() => update(query,source,sort,limit+size)}>再顯示 {Math.min(size, results.length - limit)} 家 ↓</button>)}
        {!compact && !term && source === 'all' && results.length > limit && (
          <details className={styles.disclosure}>
            <summary>依股票代號瀏覽所有企業</summary>
            <ul className={styles.companyIndex}>
              {[...results].sort((a, b) => a.companyCode.localeCompare(b.companyCode)).map(company =>
                <li key={company.id}>
                  <Link href={'/companies/' + company.id} prefetch={false}>
                    <span className={styles.code}>{company.companyCode}</span> {company.aliases[0] || company.name}
                  </Link>
                </li>)}
            </ul>
          </details>
        )}
      </div>
    </div>
  </section>;
}
