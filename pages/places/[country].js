import SearchMetadata from '../../components/SearchMetadata';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Layout from '../../components/Layout';
import PlaceSearch, { updatePlaceQuery } from '../../components/PlaceSearch';
import { useEdition } from '../../lib/edition';
import { getPlaces } from '../../lib/places-server';
import { eventMatches, facilityMatches } from '../../lib/place-records';
import { EVENT_STATUSES } from '../../lib/news-labels';
import { recordOrigin, withOrigin } from '../../lib/record-navigation';
import styles from '../../styles/Places.module.css';

const labels = { events:'環境事件', companies:'關聯企業', facilities:'EPA 廠區' };

function companiesFor(events, facilities) {
  const map = new Map();
  function entry(id, name) {
    if (!map.has(id)) map.set(id, { id, name, events:0, facilities:0 });
    return map.get(id);
  }
  events.forEach(e => e.companies.forEach(c => entry('tw-' + c.code, c.name).events++));
  facilities.forEach(f => entry(f.companyId, f.companyName).facilities++);
  return [...map.values()].sort((a,b) => b.events - a.events || b.facilities - a.facilities || a.id.localeCompare(b.id));
}

export default function Country({ country }) {
  const router = useRouter();
  const edition = useEdition();
  const search = typeof router.query.q === 'string' ? router.query.q : '';
  const term = search.trim().toLowerCase();
  const returnPath = router.asPath;
  const origin = recordOrigin(router.query.from);
  const parent = origin?.path === '/places' ? origin.href : '/places';
  const events = country.events.filter(e => eventMatches(e.title, e.sites, e.companies, term));
  const facilities = country.facilities.filter(f => facilityMatches(f, term));
  const companies = companiesFor(events, facilities);
  const rows = { events, companies, facilities };
  const kinds = ['events', 'companies', ...(country.facilities.length ? ['facilities'] : [])];
  const defaultKind = edition === 'company' ? 'companies' : !events.length && facilities.length ? 'facilities' : 'events';
  const kind = kinds.includes(router.query.kind) ? router.query.kind : defaultKind;
  const limit = Math.max(12, parseInt(router.query.n, 10) || 12);
  const collection = rows[kind];
  const totalCompanies = companiesFor(country.events, country.facilities).length;
  const mapQuery = {country:country.name, from:returnPath};
  if (term) mapQuery.q = search.trim();
  if (kind === 'facilities') Object.assign(mapQuery, {list:'facilities', events:'0'});
  if (kind === 'events') Object.assign(mapQuery, {list:'events', facilities:'0'});
  const mapLink = {pathname:'/map', query:mapQuery};

  return <Layout>
    <SearchMetadata path={'/places/' + country.slug} place={country} />
    <div className={styles.page}>
      <Link href={parent} className={styles.back}>← 所有地點</Link>
      <header className={styles.header}>
        <div><h1>{country.name}的環境紀錄</h1><p>{country.events.length} 起事件 · {totalCompanies} 家台灣企業{country.facilities.length > 0 && ' · ' + country.facilities.length + ' 筆 EPA 廠區登記'}</p></div>
      </header>
      {country.slug === 'us' && <Link className={styles.textLink} href="/emissions#us">所有廠區的排放申報 →</Link>}
      {country.slug === 'it' && <Link className={styles.textLink} href="/emissions#it-73">查看阿奧斯塔廠逐年溫室氣體排放 →</Link>}
      {country.slug === 'jp' && <Link className={styles.textLink} href="/events/tsmc-jasm-kumamoto-pfas#river-samples">坪井川上下游水質</Link>}
      <PlaceSearch label="在此地區搜尋廠名、公司或事件" value={search} onChange={q => updatePlaceQuery(router, { q, n:'' })} />
      <div className={styles.tabs} role="group" aria-label="紀錄類別">{kinds.map(key =>
        <button key={key} type="button" aria-pressed={kind === key} onClick={() => updatePlaceQuery(router,{kind:key,n:''})}>
          {labels[key]} {rows[key].length}
        </button>)}</div>
      <div className={styles.byline}><h2>{labels[kind]}</h2><span role="status">{collection.length} 筆{kind === 'events' && ' · 依事件起始日期'}</span>
        {collection.length > 0 && <Link className={styles.textLink} href={mapLink}>{kind === 'companies' ? '在地圖查看相關地點' : '在地圖查看這 ' + collection.length + (kind === 'facilities' ? ' 筆廠區' : ' 起事件')} ↗</Link>}
      </div>
      <ul className={styles.list}>
        {kind === 'events' && events.slice(0,limit).map(e =>
          <li className={styles.record} key={e.id}><span className={styles.meta}>{e.period} · {EVENT_STATUSES[e.status]?.label || e.status}</span>
            <h3><Link href={withOrigin('/events/' + e.id, returnPath)}>{e.title}</Link></h3>
            <span className={styles.meta}>{e.sites.join('、')}</span>
            <div className={styles.rowLinks}>{e.companies.map(c => <Link key={c.code} className={styles.smallLink} href={withOrigin('/companies/tw-' + c.code, returnPath)}>{c.name}</Link>)}
            {e.source && <a className={styles.smallLink} href={e.source} target="_blank" rel="noreferrer">來源文件 ↗</a>}</div>
          </li>)}
        {kind === 'companies' && companies.slice(0,limit).map(c =>
          <li className={styles.record} key={c.id}><span className={styles.meta}>{c.id.replace(/^tw-/, '')}</span>
            <h3><Link href={withOrigin('/companies/' + c.id, returnPath)}>{c.name}</Link></h3>
            <span className={styles.meta}>{[c.events > 0 && c.events + ' 起當地事件', c.facilities > 0 && c.facilities + ' 筆 EPA 廠區登記'].filter(Boolean).join(' · ')}</span>
          </li>)}
        {kind === 'facilities' && facilities.slice(0,limit).map(f =>
          <li className={styles.record} key={f.companyId+'/'+f.id}><span className={styles.meta}>{[f.city,f.state].filter(Boolean).join(', ')} · 廠區編號 {f.id}</span>
            <h3><Link href={withOrigin('/companies/'+f.companyId+'/facilities/'+f.id,returnPath)}>{f.name}</Link></h3>
            <div className={styles.rowLinks}><Link className={styles.smallLink} href={withOrigin('/companies/'+f.companyId,returnPath)}>{f.companyName}</Link>
            <span className={styles.meta}>{f.count ? 'EPA 違規紀錄 ' + f.count.toLocaleString() + ' 筆' : '本站尚無此廠區的 EPA 違規紀錄'}</span></div>
          </li>)}
      </ul>
      {!collection.length && <p className={styles.empty}>沒有符合條件的紀錄。</p>}
      {limit < collection.length && <button className={styles.more} onClick={() => updatePlaceQuery(router,{ n:String(limit + 12) })}>顯示更多（還有 {collection.length-limit} 筆）</button>}
    </div>
  </Layout>;
}

export async function getStaticPaths() {
  return { paths: getPlaces().map(c => ({ params: { country:c.slug } })), fallback:false };
}

export async function getStaticProps({ params }) {
  const country = getPlaces().find(c => c.slug === params.country);
  return country ? { props:{country} } : { notFound:true };
}
