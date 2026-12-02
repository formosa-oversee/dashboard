import { nextRecord, recordOrigin } from '../../lib/record-navigation';
import { useRef } from 'react';
import { useRouter } from 'next/router';
import { useEdition } from '../../lib/edition';
import styles from '../../components/report/Publication.module.css';
import Head from 'next/head';
import Link from 'next/link';
import { Box, Container, Grid, GridItem, Heading, Text } from '@chakra-ui/react';
import Layout from '../../components/Layout';
import ReportHero from '../../components/report/ReportHero';
import { ReportToc, MobileToc } from '../../components/report/ReportToc';
import { StatRow } from '../../components/report/Figures';
import { R } from '../../components/report/tokens';
import { ARTICLES } from '../../content/reports';
import { REPORTS, getReport, getSiblingReports, reportPath } from '../../lib/reports';
import { getReportRelations } from '../../lib/reports-server';

// 桌機三欄：左目次、中內文（約 40 字一行）、右邊留白給 wide 圖表外凸
const COLUMNS = { base: 'minmax(0, 1fr)', lg: '200px minmax(0, 680px) minmax(0, 1fr)' };

const KeyNumbers = ({ title, items }) => (
  <Box borderBottomWidth="1px" borderColor={R.rule}>
    <Container maxW="1200px" py={{ base: 8, md: 10 }}>
      <Text fontSize="12px" fontWeight={700} letterSpacing="0.2em" color={R.muted} mb={5}>{title}</Text>
      <StatRow items={items} columns={{ base: 2, md: 3, xl: 5 }}
        valueSize={{ base: '1.3rem', md: '1.6rem' }} />
    </Container>
  </Box>
);

function ReportEnd({ report, relations, revisions, edition, origin }) {
  const current = reportPath(report) + '#related';
  const companies = relations.companies.map(c => ({ key: c.id, path: '/companies/' + c.id, label: c.name + '（' + c.code + '）' }));
  const events = relations.events.map(e => ({ key: e.id, path: '/events/' + e.id, label: e.title }));
  const related = [
    { title: '相關事件', records: events },
    { title: '相關企業', records: companies },
  ];
  if (edition === 'company') related.reverse();
  const siblings = getSiblingReports(report);
  return <footer className={styles.reportEnd}>
    <div className={styles.endWidth}>
      <h2 id="related">延伸閱讀</h2>
      {related.filter(group => group.records.length).map(group =>
        <section key={group.title}><h3>{group.title}</h3><ul>
          {group.records.map(r => <li key={r.key}><Link href={nextRecord(r.path, current, origin)}>{r.label}</Link></li>)}
        </ul></section>)}
      {siblings.length > 0 && <section><h3>同一企業的其他專題</h3><ul>
        {siblings.map(r => <li key={r.slug}><Link href={nextRecord(reportPath(r), current, origin)}>{r.headline}</Link></li>)}
      </ul></section>}
      {revisions.length > 0 && <section><h3>修訂紀錄</h3><ul>
        {revisions.map(r => <li key={r.date}><time>{r.date}</time>　{r.text}</li>)}
      </ul></section>}
      <p className={styles.byline}>{report.credit || [report.org, report.note].filter(Boolean).join('。')}</p>
      <Link className={styles.back} href={origin?.href || '/reports'}>← {origin?.label || '所有專題報導'}</Link>
    </div>
  </footer>;
}

export default function ReportPage({ slug, toc, keyNumbers, revisions, relations }) {
  const report = getReport(slug);
  const Article = ARTICLES[slug];
  const articleRef = useRef(null);
  const edition = useEdition();
  const origin = recordOrigin(useRouter().query.from);

  return (
    <Layout>
      <Head>
        <title>{`${report.headline}｜${report.title}｜Formosa Oversee`}</title>
        <meta name="description" content={report.deck} />
        <meta property="og:type" content="article" />
        <meta property="og:title" content={`${report.headline}｜${report.title}`} />
        <meta property="og:description" content={report.deck} />
      </Head>
      <Box bg={R.paper} color={R.ink} fontFamily={R.sans}>
        <ReportHero report={report} origin={origin} sourcesId={toc.find(item => /來源|參考|附錄/.test(item.label))?.id} />
        {keyNumbers && <KeyNumbers {...keyNumbers} />}
        <MobileToc items={toc} articleRef={articleRef} />
        <Container maxW="1200px">
          <Grid templateColumns={COLUMNS} columnGap={{ lg: 16 }}>
            <GridItem display={{ base: 'none', lg: 'block' }}>
              <ReportToc items={toc} articleRef={articleRef} />
            </GridItem>
            <GridItem as="article" id="article-start" scrollMarginTop={R.anchorOffset} ref={articleRef} minW={0} pb={{ base: 16, md: 24 }}>
              <Article />
            </GridItem>
          </Grid>
        </Container>
        <ReportEnd report={report} relations={relations} revisions={revisions} edition={edition} origin={origin} />
      </Box>
    </Layout>
  );
}

export async function getStaticPaths() {
  const missing = REPORTS.filter(r => !ARTICLES[r.slug]).map(r => r.slug);
  if (missing.length > 0) {
    throw new Error(`lib/reports.js 的專題沒有內文，請在 content/reports/index.js 的 ARTICLES 註冊：${missing.join(', ')}`);
  }
  return { paths: REPORTS.map(r => ({ params: { slug: r.slug } })), fallback: false };
}

// 目次、數字列、修訂紀錄是純資料，build 時從內文模組取出、只放進這一篇的頁面資料
export async function getStaticProps({ params }) {
  const report = getReport(params.slug);
  const { TOC, KEY_NUMBERS = null, REVISIONS = [] } = await import(`../../content/reports/${params.slug}`);
  return {
    props: {
      slug: report.slug,
      toc: TOC,
      keyNumbers: KEY_NUMBERS,
      revisions: REVISIONS,
      relations: getReportRelations(report),
    },
  };
}
