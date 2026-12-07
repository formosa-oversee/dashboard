import Head from 'next/head';
import SearchMetadata from '../components/SearchMetadata';
import Link from 'next/link';
import styles from '../components/report/Publication.module.css';
import controls from '../styles/Controls.module.css';
import Layout from '../components/Layout';

/**
 * GitHub Pages 找不到檔案時回的頁面（靜態匯出成 out/404.html）。
 *
 * 靜態匯出的頁面是 reports.html、companies/tw-2330.html 這種形式，網址結尾多一個斜線
 * （/reports/）就會找不到。這種情況在 <head> 裡就轉到不帶斜線的網址，保留查詢字串與 #錨點，
 * 畫面不會先閃出「找不到頁面」。不帶斜線也找不到的網址才顯示下面的內容，不會無限轉址。
 */
const TRAILING_SLASH_REDIRECT = `(function () {
  var l = window.location;
  if (l.pathname.length > 1 && /\\/$/.test(l.pathname)) {
    l.replace(l.pathname.replace(/\\/+$/, '') + l.search + l.hash);
  }
})();`;

export default function NotFound() {
  return (
    <Layout>
      <SearchMetadata path="/404" />
      <Head>
        <script dangerouslySetInnerHTML={{ __html: TRAILING_SLASH_REDIRECT }} />
      </Head>
      <div className={styles.infoPage}><section className={styles.missing}>
        <p className={styles.meta}>404</p>
        <h1>找不到這個頁面</h1>
        <p className={styles.deck}>可以用公司名稱、地點或事件關鍵字查找紀錄。</p>
        <form className={controls.searchField} action="/search" role="search">
          <input type="search" name="q" aria-label="查詢公司、地點或事件" placeholder="公司、地點或事件" required />
          <button type="submit">搜尋</button>
        </form>
        <nav className={styles.links} aria-label="其他入口">
          <Link href="/">回首頁</Link><Link href="/companies">企業列表</Link><Link href="/reports">專題報導</Link>
        </nav>
      </section></div>
    </Layout>
  );
}
