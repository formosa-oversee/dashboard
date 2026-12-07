import { useMemo } from 'react';
import SearchMetadata from '../../../../components/SearchMetadata';
import AnnualEmissions from '../../../../components/AnnualEmissions';
import { getAnnualEmissions, annualSources } from '../../../../lib/annual-emissions-server';
import { packEpaRecords, unpackEpaRecords, companyWebsite } from '../../../../lib/record-data';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { getCompanyData, getAllCompanyIds } from '../../../../lib/gcs-api-server';
import { getCoordinateAccuracy } from '../../../../lib/coordinate-precision';
import { ECHO_PROGRAMS_NOTE } from '../../../../lib/echo-programs';
import { useEdition } from '../../../../lib/edition';
import { recordOrigin, withOrigin } from '../../../../lib/record-navigation';
import EpaRecordList, { epaRecord } from '../../../../components/EpaRecordList';
import Layout from '../../../../components/Layout';
import styles from '../../../../styles/Records.module.css';

const FacilityMap = dynamic(() => import('../../../../components/FacilityMap'), { ssr: false });
const present = value => value != null && value !== '' && value !== 'N/A';

function Fields({ entries }) {
  return <dl className={styles.ledger}>{entries.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{present(value) ? value : '未載明'}</dd></div>
  )}</dl>;
}

export default function FacilityDetail({ company, facility, epa, annual, sources }) {
  const records = useMemo(() => unpackEpaRecords(epa).map(epaRecord), [epa]);
  const { query } = useRouter();
  const edition = useEdition();
  const origin = recordOrigin(query.from);
  const companyPath = '/companies/' + company.id;
  const companyHref = origin?.path === companyPath ? origin.href : companyPath + '#facilities';
  const back = origin || { href: companyHref, label: '返回' + company.name };
  const lat = parseFloat(facility.coordinates?.latitude);
  const lng = parseFloat(facility.coordinates?.longitude);
  const located = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
  const accuracy = located ? getCoordinateAccuracy(facility.coordinates.latitude, facility.coordinates.longitude) : null;
  const echo = facility.echo;
  const programs = Object.entries({air: '空氣污染監控', water: '水污染監控', waste: '廢棄物管理', toxics: '有毒物質'})
    .filter(([key]) => facility.programs?.[key]).map(([, label]) => label);
  const registry = <section id="facility-profile" key="facility-profile">
    <h2 className={styles.sectionTitle}>廠區與母公司</h2>
    <Fields entries={[
      ['設施名稱', facility.name], ['設施 ID', facility.facilityId], ['登記 ID', facility.registryId],
      ['地址', facility.address], ['城市', facility.city], ['州／省', facility.state],
      ['郵遞區號', facility.zipCode], ['國家', facility.country], ['持股比例', facility.shareholding],
      ['台灣母公司', <Link className={styles.action} href={companyHref}>{company.name}（{company.companyCode}）</Link>],
      ['英文名稱', company.englishName], ['母公司地址', company.address],
      ...(company.website ? [['官方網站', <a className={styles.action} href={company.website} target="_blank" rel="noreferrer">前往公司官網 ↗</a>]] : []),
    ]} />
    {facility.ownership?.note && <details className={styles.disclosure}><summary>母公司歸屬依據</summary><p>{facility.ownership.note}</p></details>}
  </section>;
  const recordSection = <section id="facility-records" key="facility-records">
    <h2 className={styles.sectionTitle}>EPA 紀錄（{records.length.toLocaleString()}）</h2>
    <details className={styles.disclosure}><summary>收錄範圍與計數方式</summary><p className={styles.fine}>{ECHO_PROGRAMS_NOTE}</p></details>
    {records.length > 0
      ? <EpaRecordList key={facility.facilityId} records={records} facilities={[facility]} singleFacility />
      : <p>本站目前未收錄這座廠區的 EPA 違規與處分紀錄。</p>}
  </section>;
  const monitoring = <section id="monitoring" key="monitoring">
    <h2 className={styles.sectionTitle}>環境監控項目</h2>
    <p>{programs.length ? programs.join('、') : '來源未載明監控項目。'}</p>
    {present(echo?.releases?.triOnSiteLb) && <p>最近申報年度的廠內有毒化學物質（TRI）排放為 {echo.releases.triOnSiteLb.toLocaleString()} 磅（約 {Math.round(echo.releases.triOnSiteLb * .4536).toLocaleString()} 公斤）。</p>}
    {present(echo?.releases?.ghgCO2eTons) && <p>最近申報年度的溫室氣體（GHG）排放為 {echo.releases.ghgCO2eTons.toLocaleString()} 公噸 CO₂e。</p>}
    {echo?.dfrUrl && <a className={styles.action} href={echo.dfrUrl} target="_blank" rel="noreferrer">EPA 設施報告（登記 ID {echo.registryId}）↗</a>}
  </section>;
  const location = <section id="location" key="location">
    <h2 className={styles.sectionTitle}>地理位置</h2>
    {located && <div className={styles.map}>
      <FacilityMap lat={lat} lng={lng} name={facility.name} violationCount={records.length} city={facility.city} state={facility.state} />
    </div>}
    {!located && <p className={styles.fine}>來源未提供可定位這座廠區的座標。</p>}
    <Fields entries={[['緯度',facility.coordinates?.latitude],['經度',facility.coordinates?.longitude]]} />
    {accuracy && <p className={styles.fine}>原始座標精度為{accuracy.label}。{accuracy.showCircle && '虛線圈標示推估的誤差範圍。'}圓點顏色對應本站收錄的紀錄筆數。</p>}
    {located && <Link className={styles.back} href={{pathname:'/map',query:{companies:company.companyCode,events:'0',list:'facilities',pick:'f:'+company.id+'/'+facility.facilityId,from:withOrigin(companyPath+'/facilities/'+facility.facilityId,origin?.path==='/map' ? null : origin?.href,'location'),camera:[lat,lng,accuracy.showCircle ? 12 : 14].join(',')}}}>在污染地圖查看此廠區 →</Link>}
  </section>;
  const sections = edition === 'company' ? [registry,recordSection,monitoring] : [recordSection,registry,monitoring];
  if (annual) sections.push(<AnnualEmissions key="annual-emissions" annual={annual} sources={sources}/>);
  sections.push(location);
  const names = {'annual-emissions':'逐年排放申報','facility-profile':'廠區與母公司','facility-records':'EPA 紀錄','monitoring':'環境監控','location':'地理位置'};
  return <Layout>
    <SearchMetadata path={companyPath + '/facilities/' + facility.facilityId} company={company} facility={facility} />
    <article className={styles.page}>
      <header className={styles.mast}><div className={styles.mastInner}>
        <Link className={styles.back} href={back.href}>← {back.label}</Link>
        <p className={styles.meta}><span>美國 EPA 廠區</span><Link className={styles.action} href={companyHref}>{company.name}</Link></p>
        <h1 className={styles.title} lang="en">{facility.name}</h1>
        <p className={styles.meta}>{[facility.address,facility.city,facility.state].filter(present).join(', ')}</p>
        <div className={styles.mastTools}><a className={styles.action} href="#facility-records">查看本廠 {records.length.toLocaleString()} 筆紀錄</a>
          {echo?.dfrUrl && <a className={styles.action} href={echo.dfrUrl} target="_blank" rel="noreferrer">EPA 廠區原始檔 ↗</a>}
        </div>
      </div></header>
      <div className={[styles.inner,styles.content,styles.readingLayout].join(' ')}>
        <nav className={styles.sideNav} aria-label="廠區頁段落">{sections.map(section => <a key={section.key} href={'#'+section.key}>{names[section.key]}</a>)}</nav>
        <div className={styles.prose}>{sections}</div>
      </div>
    </article>
  </Layout>;
}

export async function getStaticPaths() {
  const paths = getAllCompanyIds().flatMap(id => (getCompanyData(id)?.facilities || [])
    .map(facility => ({params: {id, facilityId:facility.facilityId}})));
  return {paths, fallback:false};
}

export async function getStaticProps({ params }) {
  const company = getCompanyData(params.id);
  const facility = company?.facilities?.find(f => f.facilityId === params.facilityId);
  if (!facility) return {notFound:true};
  const {id,name,companyCode,englishName,address,website} = company;
  const records = (company.violations || []).filter(v => v.facilityId === facility.facilityId);
  return {props:{
    company:{id,name,companyCode,englishName:englishName || null,address:address || null,website:companyWebsite(website)},
    facility,
    annual: getAnnualEmissions(facility), sources: annualSources,
    epa: packEpaRecords(records)
  }};
}
