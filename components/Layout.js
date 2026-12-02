import Link from 'next/link';
import { useRouter } from 'next/router';
import { SITE } from '../lib/site';
import { editionLink, useEdition } from '../lib/edition';
import Wordmark from './Wordmark';
import css from '../styles/Site.module.css';

const navigation = [
  ['/search', '查詢紀錄'], ['/companies', '企業'], ['/places', '地點'],
  ['/map', '污染地圖'], ['/reports', '專題報導'],
];

export default function Layout({ children }) {
  const router = useRouter();
  const edition = useEdition();
  const pathname = router.pathname;
  return <div className={css.site} lang="zh-Hant-TW" data-edition={edition}>
    <a className={css.skip} href="#page-content">跳至內容</a>
    <header className={css.header}>
      <div className={css.headerInner}>
        <Wordmark />
        <nav className={css.nav} aria-label="網站導覽">
          {navigation.map(([href, label]) => <Link key={href} href={href}
            aria-current={(pathname === href || pathname.startsWith(href + '/')) ? 'page' : undefined}>{label}</Link>)}
        </nav>
      </div>
    </header>
    <main id="page-content" tabIndex={-1} className={css.content}>{children}</main>
    <footer className={css.footer}><div className={css.footInner}>
      <div><Wordmark /><p>{SITE.tagline}</p></div>
      <div className={css.footLinks}><Link href="/about">關於我們與資料來源</Link>
        <a href={SITE.instagramUrl}>Instagram</a><a href={'mailto:' + SITE.email}>聯絡我們</a>
        <a href={SITE.githubUrl}>原始碼與收錄規格</a></div>
      <div className={css.editions} role="group" aria-label="閱讀順序">
        <Link href="/versions">比較兩個版本</Link>
        <div>{[['event','事件優先'],['company','企業優先']].map(([id, label]) =>
          <Link key={id} href={editionLink(router.isReady ? router.asPath : '/versions', id)}
            scroll={false} aria-current={edition === id ? 'true' : undefined}>{label}</Link>)}</div>
      </div>
    </div></footer>
  </div>;
}
