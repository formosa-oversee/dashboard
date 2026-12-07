import { createElement } from 'react';
import Head from 'next/head';
import { currentLocale, languages, translate } from '../lib/language';
import { localizedPath } from '../lib/locale-path';
import { SITE } from '../lib/site';

const origin = 'https://formosaoversee.com';
const locales = { 'zh-Hant': 'zh_TW', en: 'en_US', ja: 'ja_JP', id: 'id_ID', vi: 'vi_VN', th: 'th_TH' };

const pages = {
  '/': ['當台灣企業到海外設廠，當地發生了什麼？', '追蹤台灣上市公司在海外工廠的環境違規與污染事件：各國政府裁罰、美國 EPA、法院、公司文件與媒體報導，逐筆查證並歸屬到台灣母公司', 'WebSite'],
  '/about': ['關於我們', '我們整理海外工廠的環境紀錄，沿持股關係找到台灣母公司，也把當地居民、政府與企業的說法連回原始文件。', 'AboutPage'],
  '/companies': ['企業名錄', '查台灣母公司名下的海外環境事件、罰款與美國廠區。', 'CollectionPage'],
  '/emissions': ['廠區排放申報', '依廠區與年度查閱美國 EPA 的化學物質、溫室氣體申報，以及歐盟排放交易登錄系統的查證排放量。', 'CollectionPage'],
  '/map': ['污染地圖', '以地圖呈現台灣上市公司在美國廠區的 EPA 環境違規分布，以及在各國的污染事件', 'CollectionPage'],
  '/places': ['地點索引', '選一個地方，閱讀當地的環境事件與調查紀錄。', 'CollectionPage'],
  '/reports': ['專題報導', '台灣企業海外據點的田野調查與深度報導。', 'CollectionPage'],
  '/search': ['查詢紀錄'],
  '/versions': ['比較閱讀版本'],
  '/type-study': ['中文字體試排'],
  '/find-motion': ['當台灣企業到海外設廠，當地發生了什麼？'],
  '/404': ['找不到頁面'],
};

const unlisted = new Set(['/search', '/versions', '/type-study', '/find-motion', '/404']);

const companySummary = {
  'zh-Hant': (name, code) => `查閱${name}（${code}）的海外環境紀錄、已收錄的事件與資料來源。`,
  en: (name, code) => `Explore overseas environmental records for ${name} (Taiwan stock code ${code}), with documented cases and sources.`,
  ja: (name, code) => `${name}（台湾証券コード ${code}）の海外における環境記録と、収録された事例・出典を確認できます。`,
  id: (name, code) => `Telusuri catatan lingkungan ${name} (kode saham Taiwan ${code}) di luar negeri beserta peristiwa yang terdokumentasi dan sumbernya.`,
  vi: (name, code) => `Tra cứu hồ sơ môi trường ở nước ngoài của ${name} (mã chứng khoán Đài Loan ${code}), các vụ việc đã ghi nhận và nguồn tư liệu.`,
  th: (name, code) => `ดูบันทึกด้านสิ่งแวดล้อมในต่างประเทศของ ${name} (รหัสหุ้นไต้หวัน ${code}) พร้อมเหตุการณ์ที่มีการบันทึกและแหล่งข้อมูล`,
};

const facilitySummary = {
  'zh-Hant': (name, place, company, id) => `${name}（${place}）的美國 EPA 廠區紀錄。查閱台灣母公司${company}與設施識別碼 ${id} 對應的環境資料。`,
  en: (name, place, company, id) => `US EPA records for ${name} (${place}), linked to Taiwanese parent ${company}. Facility ID: ${id}.`,
  ja: (name, place, company, id) => `${name}（${place}）の米国 EPA 施設記録。台湾の親会社は${company}、施設 ID は ${id} です。`,
  id: (name, place, company, id) => `Catatan fasilitas EPA AS untuk ${name} (${place}), terkait dengan perusahaan induk Taiwan ${company}. ID fasilitas: ${id}.`,
  vi: (name, place, company, id) => `Hồ sơ của EPA Hoa Kỳ về cơ sở ${name} (${place}), thuộc công ty mẹ ${company} tại Đài Loan. Mã cơ sở: ${id}.`,
  th: (name, place, company, id) => `ข้อมูลของ EPA สหรัฐฯ สำหรับโรงงาน ${name} (${place}) ซึ่งเชื่อมโยงกับบริษัทแม่ ${company} ในไต้หวัน รหัสสถานประกอบการ ${id}`,
};

const placeSummary = {
  'zh-Hant': name => `瀏覽台灣企業在${name}的環境紀錄，查閱當地事件、涉及的企業與原始資料。`,
  en: name => `Browse environmental records on Taiwanese companies in ${name}, including local incidents, companies involved and the original sources.`,
  ja: name => `${name}における台湾企業の環境記録を掲載しています。現地の事例、関係企業、一次資料を確認できます。`,
  id: name => `Telusuri catatan lingkungan perusahaan Taiwan di ${name}, termasuk peristiwa setempat, perusahaan terkait, dan sumber asli.`,
  vi: name => `Tìm hiểu hồ sơ môi trường của các doanh nghiệp Đài Loan tại ${name}, các sự kiện địa phương, doanh nghiệp liên quan và tài liệu gốc.`,
  th: name => `ดูบันทึกด้านสิ่งแวดล้อมของบริษัทไต้หวันใน${name} รวมถึงเหตุการณ์ในพื้นที่ บริษัทที่เกี่ยวข้อง และแหล่งข้อมูลต้นฉบับ`,
};

// Keep resource identifiers and registered facility names intact. Only the human-facing fields are localized.
export default function SearchMetadata({ path, event, report, company, facility, place, photo }) {
  const locale = currentLocale();
  const urlFor = (page, code) => new URL(localizedPath(page, code), origin).href;
  const canonical = urlFor(path === '/find-motion' ? '/' : path, locale);
  const [label, intro, pageType = 'WebPage'] = pages[path] || [];
  let heading = translate(label);
  let description = translate(intro);
  let article;
  if (event) {
    heading = translate(event.title);
    description = translate(event.summary);
    const listed = new Map(event.attribution.filter(link => link.shown).map(link => [link.companyCode, link]));
    article = {
      about: event.entities.map(entity => ({ '@type': 'Organization', name: entity.name })),
      // Ownership links identify companies mentioned in the record. A shareholder
      // can be linked even when the authority took action only against a subsidiary.
      mentions: [...listed.values()].map(link => ({
        '@type': 'Organization', name: link.companyName, identifier: link.companyCode,
        url: urlFor('/companies/tw-' + link.companyCode, locale),
      })),
      contentLocation: event.locations.map(location => ({
        '@type': 'Place', name: translate(location.plantSite),
        containedInPlace: { '@type': 'Country', name: translate(location.country) },
      })),
      citation: event.sources.map(source => ({
        '@type': 'CreativeWork', url: source.url, name: source.title,
        ...(source.language && { inLanguage: source.language }),
      })),
    };
  } else if (report) {
    heading = translate(report.headline);
    description = translate(report.deck);
    article = { author: { '@type': 'Organization', name: translate(report.org) } };
  } else if (facility) {
    const placeName = [facility.city, facility.state].filter(value => value && value !== 'N/A').join(', ') || translate('美國');
    heading = [facility.name, placeName, 'EPA ' + facility.facilityId].join(' · ');
    description = facilitySummary[locale](facility.name, placeName, translate(company.name), facility.facilityId);
  } else if (company) {
    heading = translate(company.name) + ' (' + company.companyCode + ')';
    description = companySummary[locale](translate(company.name), company.companyCode);
  } else if (place) {
    heading = translate(place.name) + ' · ' + translate('海外環境紀錄');
    description = placeSummary[locale](translate(place.name));
  }
  const isPublic = !unlisted.has(path);
  const type = article ? 'Article' : pageType;
  const image = photo && {
    '@type': 'ImageObject', contentUrl: new URL(photo.image, origin).href,
    caption: translate(photo.description), creditText: photo.author,
    ...(photo.source && { url: photo.source }),
    ...(photo.license && { license: 'https://creativecommons.org/licenses/by-sa/' + photo.license + '/' }),
  };
  const document = {
    '@context': 'https://schema.org', '@type': type, url: canonical,
    name: type === 'WebSite' ? SITE.name : heading, description, inLanguage: locale,
    ...(article && { mainEntityOfPage: canonical, headline: heading, publisher: { '@type': 'Organization', name: SITE.name }, ...article }),
    ...(image && { image }),
  };
  // Fields have been translated once above. Use React's native elements so the site's JSX
  // translator doesn't translate Japanese kanji or registered names a second time.
  const meta = (property, content) => createElement('meta', { key: property, property, content });
  return <Head>
    {createElement('title', null, heading + (locale === 'zh-Hant' ? '｜' : ' | ') + SITE.name)}
    {description && createElement('meta', { key: 'description', name: 'description', content: description })}
    {!isPublic && <meta key="robots" name="robots" content="noindex,follow" />}
    {path !== '/404' && <link key="canonical" rel="canonical" href={canonical} />}
    {isPublic && [...Object.keys(languages), 'x-default'].map(code =>
      <link key={'alternate-' + code} rel="alternate" hrefLang={code} href={urlFor(path, code === 'x-default' ? 'zh-Hant' : code)} />)}
    {isPublic && meta('og:type', article ? 'article' : 'website')}
    {isPublic && meta('og:site_name', SITE.name)}
    {isPublic && meta('og:title', heading)}
    {isPublic && meta('og:description', description)}
    {isPublic && meta('og:url', canonical)}
    {isPublic && meta('og:locale', locales[locale])}
    {isPublic && image && meta('og:image', image.contentUrl)}
    {isPublic && image && meta('og:image:alt', image.caption)}
    {isPublic && <script key="structured-data" type="application/ld+json" dangerouslySetInnerHTML={{
      __html: JSON.stringify(document).replace(/</g, '\\u003c'),
    }} />}
  </Head>;
}
