import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FiArrowRight, FiPause, FiPlay, FiSearch } from 'react-icons/fi';
import styles from '../styles/FieldLanding.module.css';

import { scenes } from './report/field-scenes';
import Wordmark from './Wordmark';
import {currentLocale} from '../lib/language';
import LanguageMenu from './LanguageMenu';
import { withOrigin } from '../lib/record-navigation';

export default function FieldLanding({
  initiallyPaused = false,
  title = '當台灣企業到海外設廠，當地發生了什麼？｜Formosa Oversee',
}) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(initiallyPaused);
  const [reduced, setReduced] = useState(true);
  const [searchFocus, setSearchFocus] = useState(false);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const scene = new URLSearchParams(window.location.search).get('scene');
    const index = scenes.findIndex(item => item.name === scene);
    if (index !== -1) {
      setActive(index);
      setPaused(true);
    }
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => setReduced(preference.matches);
    const syncVisibility = () => setHidden(document.hidden);
    syncPreference();
    syncVisibility();
    preference.addEventListener('change', syncPreference);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      preference.removeEventListener('change', syncPreference);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  const still = paused || reduced || searchFocus || hidden;
  useEffect(() => {
    if (still) return;
    const timer = window.setTimeout(() => setActive(index => (index + 1) % scenes.length), 10000);
    return () => window.clearTimeout(timer);
  }, [active, still]);

  const current = scenes[active];
  return <main lang="zh-Hant-TW" className={styles.page} data-still={still}>
    <Head>
      <title>{title}</title>
      <link rel="preload" as="font" type="font/woff2" href="/fonts/genryu/lead.woff2" crossOrigin="anonymous" />
      <link rel="preload" as="image" href={scenes[0].image} />
    </Head>
    <div className={styles.stage} aria-hidden="true">
      {scenes.map((s, index) =>
        <div key={s.name} className={styles.exposure} data-active={active === index}>
          <img className={styles.photograph} src={s.image} alt="" style={{objectPosition:s.position}} />
        </div>
      )}
    </div>
    <header className={styles.header}>
      <Wordmark />
      <nav className={styles.nav} aria-label="首頁導覽">
        <Link href="/search?view=event">瀏覽事件</Link>
        <Link href="/reports">專題報導</Link>
      </nav>
      <LanguageMenu/>
    </header>

    <section className={styles.query}>
      <h1><span>當台灣企業到海外設廠，</span>當地發生了什麼？</h1>
      <form action="/search" role="search" className={styles.search} onFocus={() => setSearchFocus(true)}
        onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setSearchFocus(false); }}>
        <FiSearch aria-hidden="true" />
        {currentLocale()!=='zh-Hant' && <input type="hidden" name="lang" value={currentLocale()}/> }
        <input name="q" type="search" required aria-label="搜尋環境事件、公司或地點" placeholder="搜尋環境事件、公司或地點" />
        <button type="submit" aria-label="搜尋"><FiArrowRight /></button>
      </form>
    </section>

    <footer className={styles.footer} onFocus={e => {
      if (!e.currentTarget.contains(e.relatedTarget) && e.target.matches(':focus-visible')) setPaused(true);
    }}>
      <div className={styles.caption} key={current.name}>
        <span className={styles.location} lang="en" aria-hidden="true">{current.name}</span>
        <Link href={withOrigin('/reports/' + current.report, '/?scene=' + encodeURIComponent(current.name))} className={styles.story} aria-label={'閱讀' + current.place + '的專題報導'}>
          {current.place}<FiArrowRight aria-hidden="true" />
        </Link>
        <p>{current.description}</p>
        <small>攝影　<a href={current.source} target="_blank" rel="noreferrer">{current.author}</a>
          {' / '}<a href={'https://creativecommons.org/licenses/by-sa/' + current.license + '/'} target="_blank" rel="noreferrer">CC BY-SA {current.license}</a>
        </small>
      </div>
      <div className={styles.controls} role="group" aria-label="現場照片">
        {scenes.map((s, index) =>
          <button key={s.name} className={styles.thumb} aria-label={'切換到' + s.place}
            aria-pressed={index === active} onClick={() => {setActive(index); setPaused(true);}}>
            <img src={s.image} alt="" style={{objectPosition:s.position}} />
          </button>
        )}
        {!reduced && <button className={styles.play} aria-label={paused ? '播放背景動態' : '暫停背景動態'}
          onClick={() => setPaused(value => !value)}>{paused ? <FiPlay /> : <FiPause />}</button>}
      </div>
    </footer>
  </main>;
}
