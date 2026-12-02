import { sourceLabel } from '../lib/news-labels';
import {currentLocale,translate} from '../lib/language';
import styles from '../styles/Records.module.css';
import css from '../styles/Event.module.css';

const kinds = { court: '法院文件', official: '官方文件', company: '公司文件', media: '媒體報導', ngo: '民間團體資料' };
const languages = {
  zh: '中文', 'zh-TW': '繁體中文', 'zh-CN': '簡體中文', vi: '越南文', en: '英文',
  ja: '日文', id: '印尼文', fr: '法文', it: '義大利文', ko: '韓文',
};

function SourceRow({ source, grouped }) {
  const kind = kinds[source.kind] || source.kind;
  const label = source.kind === 'media' || source.kind === 'ngo' ? sourceLabel(source) : kind;
  return <li className={styles.row}>
    <p className={css.sourceMeta}>
      {(!grouped || label !== kind) && <span>{label}</span>}
      {source.date && <span>{source.date}</span>}
      {source.language && <span>{languages[source.language] || source.language}</span>}
    </p>
    <h3 className={styles.itemTitle}>
      <a className={css.original} href={source.url} lang={translate(source.title)===source.title ? source.language : currentLocale()} hrefLang={source.language} target="_blank" rel="noreferrer">
        <span>{source.title}</span><span aria-hidden="true">↗</span>
      </a>
    </h3>
    {source.outlet && <p className={styles.fine}>{source.outlet}</p>}
    <div className={css.sourceTools}>
      {source.archiveUrl && <a className={styles.action} href={source.archiveUrl} target="_blank" rel="noreferrer">閱讀封存版本</a>}
      {source.note && <details><summary>來源備註</summary><p>{source.note}</p></details>}
    </div>
  </li>;
}

export default function EventSources({ sources, eventType }) {
  const groups = new Map();
  for (const source of sources) {
    if (!groups.has(source.kind)) groups.set(source.kind, []);
    groups.get(source.kind).push(source);
  }
  // A litigation record leads with court documents when available. Preserve
  // editorial order within each group and among the remaining source kinds.
  const order = [...groups.keys()];
  if (eventType === 'litigation' && groups.has('court')) {
    order.splice(order.indexOf('court'), 1);
    order.unshift('court');
  }
  const grouped = order.length > 1;
  return <section id="sources" tabIndex={-1} className={css.sources} aria-labelledby="sources-title">
    <h2 id="sources-title" className={[styles.sectionTitle, css.sourceHeading].join(' ')}>查閱來源 <span>{sources.length}</span></h2>
    {order.map(kind => {
      const label = kinds[kind] || kind;
      return <div key={kind} className={css.sourceGroup}>
        {grouped && <p className={css.groupLabel}>{label} <span>{groups.get(kind).length}</span></p>}
        <ul className={styles.rows} aria-label={label}>
          {groups.get(kind).map((source, index) => <SourceRow key={source.url + index} source={source} grouped={grouped} />)}
        </ul>
      </div>;
    })}
    <a href="#summary" className={css.returnToSummary}>回到事件摘要 ↑</a>
  </section>;
}
