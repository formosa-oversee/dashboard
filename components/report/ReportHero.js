import Link from 'next/link';
import { publishedLabel, formatMonth } from '../../lib/reports';
import { scenes } from './field-scenes';
import styles from './Publication.module.css';

const field = Object.fromEntries(scenes.map(scene => [scene.name, scene]));
const photographs = {
  'walsin-indonesia-nickel': field.Morowali,
  'formosa-plastics-overseas-pollution': field['Hà Tĩnh'],
  'formosa-plastics-community-voices': field['Port Lavaca'],
  'kumamoto-jasm': field.Kumamoto,
  'kumamoto-notes-1': field.Kumamoto,
  'kumamoto-notes-2': {
    image: '/reports/kumamoto-notes-2/image1.jpg', description: '團隊與熊本環境思考會成員座談。',
    author: 'Formosa Oversee', position: '50% 57%',
  },
  'kumamoto-notes-3': {
    image: '/reports/kumamoto-notes-3/image2.jpg', description: '團隊於熊本大學訪問牧野厚史與鹿嶋洋教授。',
    author: 'Formosa Oversee', position: '50% 54%',
  },
};

export const getReportPhoto = report => photographs[report.slug];

export function ReportPhoto({ report }) {
  const photo = getReportPhoto(report);
  if (!photo) return null;
  return <figure className={styles.photo}>
    <img src={photo.image} alt="" style={{ objectPosition: photo.position }} />
    <figcaption>
      {photo.description}{' '}
      {photo.source ? <a href={photo.source} target="_blank" rel="noreferrer">{photo.author}</a> : photo.author}
      {photo.license && <> · <a href={'https://creativecommons.org/licenses/by-sa/' + photo.license + '/'} target="_blank" rel="noreferrer">CC BY-SA {photo.license}</a></>}
    </figcaption>
  </figure>;
}

export default function ReportHero({ report, origin, sourcesId }) {
  return <header className={styles.mast}>
    <div className={styles.width}>
      <Link className={styles.back} href={origin?.href || '/reports'}>← {origin?.label || '所有專題報導'}</Link>
      <div className={styles.spread}>
        <div>
          <p className={styles.meta}>{report.title}</p>
          <h1 className={styles.headline}>{report.headline}</h1>
          <p className={styles.deck}>{report.deck}</p>
          <p className={styles.byline}>{report.org}<br />
            {report.fieldworkAt && <>田野調查 {formatMonth(report.fieldworkAt)} · </>}
            發布 {publishedLabel(report)} · 閱讀約 {report.readingMinutes} 分鐘
          </p>
          <div className={styles.links}>
            <a href="#article-start">開始閱讀 ↓</a>
            {sourcesId && <a href={'#' + sourcesId}>查閱來源</a>}
            <a href="#related">相關紀錄</a>
          </div>
        </div>
        <ReportPhoto report={report} />
      </div>
    </div>
  </header>;
}
