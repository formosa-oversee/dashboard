import Head from 'next/head';
import Link from 'next/link';
import { FiArrowRight } from 'react-icons/fi';
import Layout from '../components/Layout';
import { editionLink } from '../lib/edition';
import news from '../data/news.json';
import { eventSummary } from '../lib/home-discovery';
import styles from '../styles/Versions.module.css';

export function getStaticProps() {
  const incident = news.events.find(e => e.id === 'formosa-ha-tinh-2016-marine-pollution');
  const owner = incident.attribution.find(a => a.companyCode === '1301' && a.shown);
  return {props:{event:eventSummary(incident), company:{name:owner.companyName, code:owner.companyCode}}};
}

export default function Versions({ event, company }) {
  return <Layout>
    <Head><title>比較閱讀版本｜Formosa Oversee</title><meta name="robots" content="noindex" /></Head>
    <div className={styles.wrap}>
      <header><h1>比較閱讀版本</h1><p>從同一筆越南河靜紀錄開始。兩版共用首頁、資料和出處，差別在第一步先看到什麼。</p></header>
      <div className={styles.options}>
        {['event','company'].map(id => {
          const isEvent = id === 'event';
          const record = '/events/' + event.id;
          return <section key={id}>
            <h2>{isEvent ? '先看事件' : '先查企業'}</h2>
            <p>{isEvent ? '先看當地發生什麼事、判斷根據，再追到涉及的企業。' : '先找台灣母公司與海外關係，再查相關事件、廠區與裁罰。'}</p>
            <div className={styles.sample}>
              <small>{isEvent ? event.period : company.code + ' · 台灣上市公司'}</small>
              <h3>{isEvent ? event.title : company.name}</h3>
              <p>{isEvent ? '越南河靜' : event.title}</p>
            </div>
            <Link className={styles.choose} href={editionLink('/search?q=河靜',id)}>用這版查河靜 <FiArrowRight aria-hidden="true" /></Link>
            <div className={styles.links}>
              <Link href={editionLink('/',id)}>從首頁開始</Link>
              <Link href={editionLink(record,id)}>看同一件事件</Link>
              <Link href={editionLink('/companies/tw-'+company.code,id)}>看同一家公司</Link>
            </div>
          </section>;
        })}
      </div>
      <p className={styles.note}>內頁頁尾可以在原頁切換閱讀順序。另開兩個分頁，也可以並排比較。</p>
    </div>
  </Layout>;
}
