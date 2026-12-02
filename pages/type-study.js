import Head from 'next/head';
import Link from 'next/link';
import { useState } from 'react';
import FieldLanding from '../components/FieldLanding';
import news from '../data/news.json';
import { eventPeriod } from '../lib/news-labels';
import styles from '../styles/TypeStudy.module.css';

const faces = [
  ['genryu', '源流明體'],
  ['genseki', '源石黑體'],
  ['iansui', '芫荽'],
  ['system', '原版'],
];
const incidentId = 'formosa-ha-tinh-2016-marine-pollution';
const lawsuitId = 'formosa-ha-tinh-taipei-lawsuit';

export function getStaticProps() {
  const samples = [incidentId, lawsuitId].map(id => {
    const event = news.events.find(entry => entry.id === id);
    return { id, title: event.title, period: eventPeriod(event), excerpt: event.summary.split('。')[0] + '。' };
  });
  return { props: { samples } };
}

export default function TypeStudy({ samples }) {
  const [face, setFace] = useState('genryu');
  const [incident] = samples;
  return <div className={styles.study} data-face={face} lang="zh-Hant-TW">
    <nav className={styles.tools} aria-label="字體試排">
      <div className={styles.picker} role="group" aria-label="比較標題字體">
        {faces.map(([id, name]) => <button type="button" key={id} aria-pressed={face === id} onClick={() => setFace(id)}>{name}</button>)}
      </div>
      <div className={styles.jumps}><a href="#landing">首頁</a><a href="#case">內頁</a></div>
    </nav>
    <div className={styles.hero} id="landing"><FieldLanding initiallyPaused title="中文字體試排｜Formosa Oversee" /></div>
    <Head>
      <meta name="robots" content="noindex" />
    </Head>
    <section className={styles.proof} id="case" aria-label="河靜事件字體試排">
      <div>
        <p className={styles.label}>搜尋結果 · 河靜</p>
        <ul className={styles.results}>{samples.map(record =>
          <li key={record.id}><Link href={'/events/' + record.id} className={styles.resultTitle}>{record.title}</Link>
            <small>{record.period}</small></li>
        )}</ul>
      </div>
      <article className={styles.article}>
        <p className={styles.label}>事件紀錄 · 越南河靜 <span lang="vi">Hà Tĩnh</span></p>
        <h2 className={styles.articleTitle}>{incident.title}</h2>
        <small>{incident.period}</small>
        <p className={styles.excerpt}>{incident.excerpt}</p>
        <Link href={'/events/' + incident.id}>閱讀事件紀錄 →</Link>
      </article>
    </section>
  </div>;
}
