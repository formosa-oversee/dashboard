import Head from 'next/head';
import Layout from '../components/Layout';
import HomeDiscovery from '../components/HomeDiscovery';
import news from '../data/news.json';
import { eventSummary } from '../lib/home-discovery';
import { getCompanyDirectory } from '../lib/gcs-api-server';

export function getStaticProps() {
  return { props: { companies: getCompanyDirectory(), events: news.events.map(eventSummary) } };
}

export default function SearchPage(props) {
  return <Layout>
    <Head><title>查詢紀錄｜Formosa Oversee</title></Head>
    <HomeDiscovery {...props} />
  </Layout>;
}
