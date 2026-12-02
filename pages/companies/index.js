import Head from 'next/head';
import Layout from '../../components/Layout';
import CompanyDirectory from '../../components/CompanyDirectory';
import enforcement from '../../data/enforcement.json';
import { getCompanyDirectory } from '../../lib/gcs-api-server';

export default function Companies({ companies, snapshotDate }) {
  return <Layout><Head><title>企業名錄｜Formosa Oversee</title></Head><CompanyDirectory companies={companies} snapshotDate={snapshotDate} /></Layout>;
}

export async function getStaticProps() {
  return { props: { companies: getCompanyDirectory(), snapshotDate:enforcement.snapshotDate } };
}
