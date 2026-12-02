import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Layout from '../../components/Layout';
import { ReportPhoto } from '../../components/report/ReportHero';
import { useEdition } from '../../lib/edition';
import { listReports, reportPath, publishedLabel } from '../../lib/reports';
import { withOrigin } from '../../lib/record-navigation';
import styles from '../../components/report/Publication.module.css';

const reports = listReports();
const companies = [...new Map(reports.flatMap(r => r.companies).map(c => [c.code, c])).values()];

function ReportRow({ report, href, id }) {
  return <article className={styles.row} id={id}>
    <p className={styles.meta}><span>{report.kicker}</span><span>{report.companies.map(c => c.name).join('、')}</span></p>
    <div><h3><Link href={href}>{report.headline}</Link></h3><p className={styles.rowDeck}>{report.deck}</p></div>
    <p className={styles.rowMeta}><span>{publishedLabel(report)}</span><span>約 {report.readingMinutes} 分鐘</span></p>
  </article>;
}

export default function Reports() {
  const router = useRouter();
  const edition = useEdition();
  const company = companies.find(c => c.code === router.query.company);
  const shown = company ? reports.filter(r => r.companies.some(c => c.code === company.code)) : reports;
  const listPath = company ? '/reports?company=' + company.code : '/reports';
  const feature = shown[0];
  const corporate = edition === 'company';
  const groups = corporate
    ? (company ? [company] : companies).map(c => ({key: c.code, title: c.name + ' ' + c.code, items: shown.filter(r => r.companies.some(item => item.code === c.code))}))
    : [{key: 'archive', title: '更多專題', items: shown.slice(1)}];
  const featureId = feature && 'report-' + feature.slug;

  return <Layout>
    <Head><title>專題報導｜Formosa Oversee</title><meta name="description" content="台灣企業海外據點的田野調查與深度報導。" /></Head>
    <div className={styles.archive}><div className={styles.width}>
      <header className={styles.indexHead}><h1>專題報導</h1><span>{shown.length} 篇</span></header>
      {companies.length > 1 && <nav aria-label="依公司篩選專題" className={styles.filters}>
        {[{code: '', name: '全部專題'}, ...companies].map(c => <Link key={c.code}
          href={c.code ? {pathname: '/reports', query: {...router.query, company:c.code}} : {pathname:'/reports', query: Object.fromEntries(Object.entries(router.query).filter(([key]) => key !== 'company'))}}
          shallow scroll={false} aria-current={c.code === (company?.code || '') ? 'page' : undefined}>{c.name}</Link>)}
      </nav>}

      {!corporate && feature && <article className={styles.feature} id={featureId}>
        <ReportPhoto report={feature} />
        <div className={styles.featureCopy}>
          <p className={styles.meta}>{feature.kicker}</p>
          <h2><Link href={withOrigin(reportPath(feature), listPath + '#' + featureId)}>{feature.headline}</Link></h2>
          <p className={styles.deck}>{feature.deck}</p>
          <p className={styles.byline}>{publishedLabel(feature)} · 閱讀約 {feature.readingMinutes} 分鐘</p>
        </div>
      </article>}

      {groups.filter(group => group.items.length).map(group => <section className={styles.list} key={group.key}>
        <h2>{group.title}</h2>
        {group.items.map(report => {
          const id = 'report-' + group.key + '-' + report.slug;
          return <ReportRow key={report.slug} report={report} id={id} href={withOrigin(reportPath(report), listPath + '#' + id)} />;
        })}
      </section>)}
    </div></div>
  </Layout>;
}
