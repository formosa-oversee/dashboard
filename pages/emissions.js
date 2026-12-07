import SearchMetadata from '../components/SearchMetadata';
import Link from 'next/link';
import Layout from '../components/Layout';
import aosta from '../data/aosta-ets.json';
import { annualSources, getAnnualDirectory } from '../lib/annual-emissions-server';
import { currentLocale } from '../lib/language';
import styles from '../styles/AnnualEmissions.module.css';

export function getStaticProps() {
  return { props: { sites: getAnnualDirectory(), sources: annualSources } };
}

export default function Emissions({ sites, sources }) {
  const format = new Intl.NumberFormat(currentLocale());
  const groups = [...new Set(sites.map(site => site.companyCode))];
  return <Layout><SearchMetadata path="/emissions" />
    <article className={styles.directory}><h1>廠區排放申報</h1>
      <p>依廠區與年度查閱美國 EPA 的化學物質、溫室氣體申報，以及歐盟排放交易登錄系統的查證排放量。</p>
      <nav className={styles.links} aria-label="選擇申報地區"><a href="#us">美國</a><a href="#it-73">義大利</a></nav>
      <h2 id="us">美國 EPA 廠區申報</h2>
      <p>TRI 列出 1987–2024 年間的化學物質申報份數，GHGRP 列出 2010–2023 年間有直接溫室氣體排放量的年度數。</p>
      <div className={styles.links}><a href={sources.tri} target="_blank" rel="noreferrer">EPA 化學物質排放清冊</a>
        <a href={sources.ghgFile} target="_blank" rel="noreferrer">EPA 溫室氣體原始工作簿（ZIP）</a></div>
      <details><summary>收錄與比對方式</summary><p>以 EPA 的廠區與申報識別碼比對。只收錄可確認歸屬的完整年度；交接年度及識別碼衝突的紀錄予以排除。同一廠區的多張許可證合併列一次。</p></details>
      {groups.map(code => {
        const group = sites.filter(s => s.companyCode === code);
        return <section key={code}><h2>{group[0].company} <small>{code}</small></h2>
          <ul>{group.map(site => <li key={site.registryId}>
            <Link href={site.href+'#annual-emissions'}><span translate="no">{site.name}</span></Link>
            <small><span translate="no">{site.city}, {site.state} · {site.first}–{site.last}</span></small>
            <small>TRI · {format.format(site.tri)}　 GHGRP · {format.format(site.ghg)}</small>
          </li>)}</ul></section>;
      })}
      <section id="it-73"><h2>義大利阿奧斯塔鋼廠</h2>
        <p>歐盟登錄系統列出的年度查證排放量，單位為公噸 CO₂e。華新麗華於 2022 年 12 月取得控制，自下一個完整年度起列示。</p>
        <p translate="no">Cogne Acciai Speciali S.p.A. · IT-A-92</p>
        <ul>{Object.entries(aosta.years).sort(([a],[b]) => Number(b)-Number(a)).map(([year, value]) =>
          <li key={year}><strong>{year}</strong>　{format.format(value)} t CO₂e</li>)}</ul>
        <div className={styles.links}><a href={aosta.url}>歐盟查證排放量原始檔（XLSX）</a>
          <a href={aosta.permit}>義大利主管機關的設施對照文件</a>
          <Link href="/events/walsin-cogne-aosta-2024-nickel-air">閱讀廠界空氣監測事件</Link></div>
      </section>
    </article></Layout>;
}
