import Link from 'next/link';
import { useRouter } from 'next/router';
import { basePathname } from '../lib/locale-path';
import { SITE } from '../lib/site';
import { useEdition } from '../lib/edition';
import Wordmark from './Wordmark';
import {useContext} from 'react';
import LanguageMenu, { LanguageContext } from './LanguageMenu';
import css from '../styles/Site.module.css';

const navigation = [
  ['/search', '查詢紀錄'], ['/companies', '企業'], ['/places', '地點'],
  ['/map', '污染地圖'], ['/reports', '專題報導'],
];

export default function Layout({ children }) {
  const {code,choose}=useContext(LanguageContext);
  const router = useRouter();
  const edition = useEdition();
  const pathname = basePathname(router.pathname);
  return <div className={css.site} lang="zh-Hant-TW" data-edition={edition}>
    <a className={css.skip} href="#page-content">跳至內容</a>
    <header className={css.header}>
      <div className={css.headerInner}>
        <Wordmark />
        <nav className={css.nav} aria-label="網站導覽">
          {navigation.map(([href, label]) => <Link key={href} href={href}
            aria-current={(pathname === href || pathname.startsWith(href + '/')) ? 'page' : undefined}>{label}</Link>)}
        </nav>
        <LanguageMenu/>
      </div>
    </header>
    <main id="page-content" tabIndex={-1} className={css.content}>{children}</main>
    <footer className={css.footer}><div className={css.footInner}>
      <div><Wordmark /><p>{SITE.tagline}</p>{code!=='zh-Hant' && <p>本頁為機器翻譯。 <button className={css.originalLanguage} onClick={()=>choose('zh-Hant')}>閱讀中文原文</button></p>}</div>
      <div className={css.footLinks}><Link href="/about">關於我們與資料來源</Link>
        <a href={SITE.instagramUrl}>Instagram</a><a href={'mailto:' + SITE.email}>聯絡我們</a>
        <a href={SITE.githubUrl}>原始碼與收錄規格</a></div>
    </div></footer>
  </div>;
}
