import SearchMetadata from '../../components/SearchMetadata';
import Layout from '../../components/Layout';
import CompanyDirectory from '../../components/CompanyDirectory';
import enforcement from '../../data/enforcement.json';
import { getCompanyDirectory } from '../../lib/gcs-api-server';

export default function Companies({ companies, snapshotDate }) {
  return <Layout><SearchMetadata path="/companies" /><CompanyDirectory companies={companies} snapshotDate={snapshotDate} /></Layout>;
}

export async function getStaticProps() {
  return { props: { companies: getCompanyDirectory(), snapshotDate:enforcement.snapshotDate } };
}
