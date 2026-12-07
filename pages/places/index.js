import { containsTerm } from '../../lib/place-records';
import SearchMetadata from '../../components/SearchMetadata';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { FiArrowRight } from 'react-icons/fi';
import Layout from '../../components/Layout';
import PlaceSearch, { updatePlaceQuery } from '../../components/PlaceSearch';
import { useEdition } from '../../lib/edition';
import { getPlaces } from '../../lib/places-server';
import styles from '../../styles/Places.module.css';

export default function PlaceIndex({ countries }) {
  const router = useRouter();
  const edition = useEdition();
  const search = typeof router.query.q === 'string' ? router.query.q : '';
  const term = search.trim().toLowerCase();
  const companiesFirst = edition === 'company';
  const matches = countries.flatMap(c => {
    const global = !term || containsTerm(c.name,term);
    const events = global ? c.events : c.events.filter(e => containsTerm(e.sites,term) || containsTerm(e.title,term));
    const facilities = global ? c.facilities : c.facilities.filter(f => containsTerm(f.site,term));
    if (!events.length && !facilities.length) return [];
    const codes = new Set([...events.flatMap(e => e.codes), ...facilities.map(f => f.code)]);
    return [{ ...c, events:events.length, facilities:facilities.length, latest:events[0]?.title || facilities[0]?.site,
      companies:[...codes].map(code => c.names[code]) }];
  }).sort((a,b) => companiesFirst ? b.companies.length - a.companies.length : b.events - a.events);
  return <Layout>
    <SearchMetadata path="/places" />
    <div className={styles.page}>
      <header className={styles.header}>
        <div><h1>地點索引</h1><p>{companiesFirst ? '依國家或地區，查閱台灣企業與當地紀錄。' : '選一個地方，閱讀當地的環境事件與調查紀錄。'}</p></div>
        <Link className={styles.textLink} href="/map">在地圖上瀏覽 ↗</Link>
      </header>
      <PlaceSearch label="搜尋國家、城市或廠址" value={search} onChange={q => updatePlaceQuery(router, { q })} />
      <div className={styles.byline}><span role="status">{matches.length} 個國家或地區</span><span>{companiesFirst ? '依收錄企業家數' : '依收錄事件數'}</span></div>
      <ul className={styles.list}>{matches.map(c => {
        const query = { country: c.slug, ...(term ? { from: router.asPath } : {}) };
        if (term && !c.name.includes(term)) query.q = search;
        const context = companiesFirst ? c.companies.slice(0, 4).join('、') : c.latest;
        return <li key={c.slug}><Link className={styles.place} href={{ pathname:'/places/[country]', query }}>
          <strong>{c.name}</strong><span><span className={styles.meta}>
            {companiesFirst ? c.companies.length + ' 家企業' : c.events + ' 起事件'}{c.facilities > 0 && ' · ' + c.facilities + ' 筆 EPA 廠區登記'}
          </span><span className={styles.context}>{context}</span></span><FiArrowRight aria-hidden="true" />
        </Link></li>;
      })}</ul>
      {matches.length === 0 && <p className={styles.empty}>查無相符地點，可改用國家名稱或英文城市名。</p>}
      <div className={styles.actions}><Link className={styles.smallLink} href="/companies">依公司查詢</Link><Link className={styles.smallLink} href="/about">資料來源與收錄方法</Link></div>
    </div>
  </Layout>;
}

export async function getStaticProps() {
  const countries = getPlaces().map(c => {
    const names = Object.create(null);
    const events = c.events.map(e => {
      e.companies.forEach(company => { names[company.code] = company.name; });
      return { title:e.title, sites:e.sites.join(' '), codes:e.companies.map(company => company.code) };
    });
    const facilities = c.facilities.map(f => {
      const code = f.companyId.replace(/^tw-/, '');
      if (!names[code]) names[code] = f.companyName;
      return { code, site:[f.name,f.city,f.state].filter(Boolean).join(' · ') };
    });
    return { name:c.name, slug:c.slug, events, facilities, names:{...names} };
  });
  return { props: { countries } };
}
