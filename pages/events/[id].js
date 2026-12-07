import SearchMetadata from '../../components/SearchMetadata';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEdition } from '../../lib/edition';
import styles from '../../styles/Records.module.css';
import css from '../../styles/Event.module.css';
import Layout from '../../components/Layout';
import KumamotoWater from '../../components/KumamotoWater';
import waterSamples from '../../data/kumamoto-water.json';
import EventSources from '../../components/EventSources';
import { EventReportLinks } from '../../components/report/CompanyReports';
import { EVENT_STATUSES, EVENT_TYPES, eventPeriod } from '../../lib/news-labels';
import { recordOrigin, nextRecord } from '../../lib/record-navigation';
import news from '../../data/news.json';

export function getStaticPaths() {
  return { paths: news.events.map(e => ({ params: { id: e.id } })), fallback: false };
}

export function getStaticProps({ params }) {
  const event = news.events.find(e => e.id === params.id);
  if (!event) return { notFound: true };
  const related = news.events.filter(e => event.related?.eventIds?.includes(e.id))
    .map(({ id, title, dateStart, type }) => ({ id, title, dateStart, type }));
  return { props: { event, related, water: event.id === 'tsmc-jasm-kumamoto-pfas' ? waterSamples : null } };
}

// Add paragraph breaks only at existing sentence endings. Keep short summaries
// and trailing clauses together, and retain the exact text and punctuation.
function summaryParagraphs(text) {
  const paragraphs = [];
  let start = 0;
  for (const match of text.matchAll(/。+[」』”’）】]*/gu)) {
    const end = match.index + match[0].length;
    if (end - start >= 95 && text.length - end >= 45) {
      paragraphs.push(text.slice(start, end));
      start = end;
    }
  }
  return [...paragraphs, text.slice(start)];
}

export default function EventDetail({ event, related, water }) {
  const { query } = useRouter();
  const edition = useEdition();
  const origin = recordOrigin(query.from);
  const back = origin || { href: '/search?view=event', label: '瀏覽全部事件' };
  const eventPath = '/events/' + event.id;
  const type = EVENT_TYPES[event.type];
  const status = EVENT_STATUSES[event.status];
  const holdings = event.attribution.filter(a => a.shown);
  const companyCount = new Set(holdings.map(item => item.companyCode)).size;
  const ownership = <section id="companies">
    <h2 className={styles.sectionTitle}>台灣公司關係</h2>
    <p className={styles.fine}>有效持股依收錄財報計算，事件當時的比例可能不同。</p>
    <ul className={styles.rows}>{holdings.map((holding, index) => {
      const group = event.groupControl?.find(g => g.group === holding.group);
      return <li key={index} className={styles.row}>
        <h3 className={styles.itemTitle}><Link href={nextRecord('/companies/tw-' + holding.companyCode, eventPath + '#companies', origin, event.id)}>{holding.companyName}（{holding.companyCode}）</Link></h3>
        <p>{holding.entity}{holding.effectivePct != null && ' · 有效持股 ' + holding.effectivePct + '%'}</p>
        {holding.reason === 'group' && group && <p className={styles.fine}>{group.group}合計 {group.totalPct}%，依集團規則列入。</p>}
        {(holding.path?.length > 0 || holding.basis) && <details>
          <summary>持股鏈與歸屬依據</summary>
          {holding.path?.length > 0 && <p>{holding.path.join(' → ')}</p>}
          {holding.basis && <p>{holding.basis}</p>}
        </details>}
      </li>;
    })}</ul>
  </section>;
  const companyFirst = edition === 'company';
  const summary = <section id="summary" tabIndex={-1} aria-labelledby="summary-title" className={css.summary}>
    <h2 id="summary-title" className={companyFirst ? styles.sectionTitle : css.srOnly}>事件摘要</h2>
    {summaryParagraphs(event.summary).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
    <EventReportLinks eventId={event.id} />
    {event.id === 'walsin-cogne-aosta-2024-nickel-air' &&
      <Link className={styles.nameLink} href="/emissions#it-73">查看阿奧斯塔廠逐年溫室氣體排放 →</Link>}
  </section>;
  const nav = [
    ['summary', '事件摘要'], ['sources', '查閱來源（' + event.sources.length + '）'],
    ...(water ? [['river-samples', '坪井川上下游水質']] : []),
    ...(related.length ? [['related', '相關事件']] : []),
  ];
  const companyLink = ['companies', '台灣公司關係（' + companyCount + '）'];
  if (companyFirst) nav.unshift(companyLink);
  else nav.push(companyLink);
  return <Layout>
    <SearchMetadata path={eventPath} event={event} />
    <article className={[styles.page, styles.inner, css.article].join(' ')} lang="zh-Hant-TW">
      <header className={css.mast}>
        <Link className={styles.back} href={back.href}>← {back.label}</Link>
        <p className={css.kicker}><span>{type?.label || event.type}</span><span>{status?.label || event.status}</span></p>
        <h1 className={styles.eventTitle}>{event.title}</h1>
        <p className={css.dateline}><span>{eventPeriod(event)}</span><span>{event.locations.map(l => l.plantSite).join('、')}</span>
          <a href="#sources">查閱 {event.sources.length} 筆來源 ↓</a>
        </p>
      </header>
      <div className={css.layout}>
        {companyFirst ? ownership : summary}
        <nav className={css.nav} aria-label="事件頁段落">
          {nav.map(([id, label]) => <a key={id} href={'#' + id}>{label}</a>)}
        </nav>
        <div className={css.body}>
          {companyFirst && summary}
          {water && <KumamotoWater data={water} />}
          <EventSources sources={event.sources} eventType={event.type} />
          {related.length > 0 && <section id="related">
            <h2 className={styles.sectionTitle}>相關事件</h2>
            <ul className={styles.rows}>{related.map(e => <li className={styles.row} key={e.id}>
              <p className={styles.fine}>{[e.dateStart, EVENT_TYPES[e.type]?.label].filter(Boolean).join(' · ')}</p>
              <Link className={styles.nameLink} href={nextRecord('/events/' + e.id, eventPath + '#related', origin)}>{e.title} →</Link>
            </li>)}</ul>
          </section>}
          {!companyFirst && ownership}
          <Link className={styles.back} href={back.href}>← {back.label}</Link>
        </div>
      </div>
    </article>
  </Layout>;
}
