import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { Badge } from '@chakra-ui/react';
import { useEdition } from '../../lib/edition';
import styles from '../../styles/Records.module.css';
import Layout from '../../components/Layout';
import { EventReportLinks } from '../../components/report/CompanyReports';
import { EVENT_STATUSES, EVENT_TYPES, eventPeriod, sourceLabel } from '../../lib/news-labels';
import { recordOrigin, nextRecord } from '../../lib/record-navigation';
import news from '../../data/news.json';

export function getStaticPaths() {
  return { paths: news.events.map(e => ({ params: { id: e.id } })), fallback: false };
}

export function getStaticProps({ params }) {
  const event = news.events.find(e => e.id === params.id);
  if (!event) return { notFound: true };
  const related = news.events.filter(e => event.related?.eventIds?.includes(e.id)).map(({ id, title }) => ({ id, title }));
  return { props: { event, related } };
}

export default function EventDetail({ event, related }) {
  const { query } = useRouter();
  const edition = useEdition();
  const origin = recordOrigin(query.from);
  const back = origin || { href: '/search?view=event', label: '瀏覽全部事件' };
  const eventPath = '/events/' + event.id;
  const type = EVENT_TYPES[event.type];
  const status = EVENT_STATUSES[event.status];
  const holdings = event.attribution.filter(a => a.shown);
  const companyCount = new Set(holdings.map(item => item.companyCode)).size;
  const sources = <section id="sources" key="sources">
    <h2 className={styles.sectionTitle}>查閱來源</h2>
    <ul className={styles.rows}>
      {event.sources.map((source, index) => <li className={styles.row} key={index}>
        <p className={styles.meta}>{[sourceLabel(source), source.outlet, source.date].filter(Boolean).join(' · ')}</p>
        <h3 className={styles.itemTitle}><a href={source.url} target="_blank" rel="noreferrer">{source.title} ↗</a></h3>
        {source.archiveUrl && <a className={styles.action} href={source.archiveUrl} target="_blank" rel="noreferrer">閱讀封存版本</a>}
        {source.note && <details><summary>來源備註</summary><p>{source.note}</p></details>}
      </li>)}
    </ul>
  </section>;
  const ownership = <section id="companies" key="companies">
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
  const summary = <section id="summary" key="summary">
    <h2 className={styles.sectionTitle}>事件摘要</h2>
    <p className={styles.lede}>{event.summary}</p>
    <div style={{marginTop: 12}}><EventReportLinks eventId={event.id} /></div>
  </section>;
  const companyFirst = edition === 'company';
  const sections = companyFirst ? [ownership, summary, sources] : [summary, sources, ownership];
  const labels = { companies: '台灣公司關係（' + companyCount + '）', summary: '事件摘要', sources: '查閱來源（' + event.sources.length + '）' };
  return <Layout>
    <Head><title>{event.title}｜Formosa Oversee</title></Head>
    <article className={styles.page} lang="zh-Hant-TW">
      <header className={styles.mast}><div className={styles.mastInner}>
        <Link className={styles.back} href={back.href}>← {back.label}</Link>
        <p className={styles.meta}><span>{type?.label || event.type}</span><Badge variant="outline" colorScheme={status?.color}>{status?.label || event.status}</Badge></p>
        <h1 className={styles.eventTitle}>{event.title}</h1>
        <p className={styles.meta}><span>{eventPeriod(event)}</span><span>{event.locations.map(l => l.plantSite).join('、')}</span></p>
      </div></header>
      <div className={[styles.inner, styles.content, styles.readingLayout].join(' ')}>
        <nav className={styles.sideNav} aria-label="事件頁段落">
          {sections.map(section => <a key={section.key} href={'#' + section.key}>{labels[section.key]}</a>)}
          {related.length > 0 && <a href="#related">相關事件</a>}
        </nav>
        <div className={styles.prose}>
          {sections}
          {related.length > 0 && <section id="related">
            <h2 className={styles.sectionTitle}>相關事件</h2>
            <ul className={styles.rows}>{related.map(e => <li className={styles.row} key={e.id}>
              <Link className={styles.nameLink} href={nextRecord('/events/' + e.id, eventPath, origin)}>{e.title} →</Link>
            </li>)}</ul>
          </section>}
          <Link className={styles.back} href={back.href}>← {back.label}</Link>
        </div>
      </div>
    </article>
  </Layout>;
}
