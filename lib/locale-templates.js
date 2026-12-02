const words = {
  en:{events:['event','events'],companies:['company','companies'],results:['result','results'],facilities:['facility record','facility records']},
  ja:{events:'件の事件',companies:'社',results:'件',facilities:'件の施設記録'},
  id:{events:'peristiwa',companies:'perusahaan',results:'hasil',facilities:'catatan fasilitas'},
  vi:{events:'sự kiện',companies:'doanh nghiệp',results:'kết quả',facilities:'hồ sơ cơ sở'},
  th:{events:'เหตุการณ์',companies:'บริษัท',results:'ผลลัพธ์',facilities:'รายการสถานประกอบการ'},
};
const units={'件事件':'events','起事件':'events','家企業':'companies','筆結果':'results','筆廠區':'facilities'};
const records = { en:['record','records'], ja:'件', id:'catatan', vi:'hồ sơ', th:'รายการ' };
const labels = {
  '筆 EPA 紀錄': ['EPA record','EPA records','件の EPA 記録','catatan EPA','hồ sơ EPA','รายการของ EPA'],
  '筆 EPA 違規': ['EPA violation','EPA violations','件の EPA 違反記録','pelanggaran EPA','vi phạm do EPA ghi nhận','รายการละเมิดที่ EPA บันทึก'],
  '件環境事件': ['environmental event','environmental events','件の環境事案','peristiwa lingkungan','sự kiện môi trường','เหตุการณ์ด้านสิ่งแวดล้อม'],
  '筆罰款': ['penalty','penalties','件の罰金','denda','khoản phạt','รายการค่าปรับ'],
  '座美國廠區': ['US facility','US facilities','か所の米国内施設','fasilitas di AS','cơ sở tại Hoa Kỳ','สถานประกอบการในสหรัฐฯ'],
  '座 EPA 廠區': ['EPA facility','EPA facilities','か所の EPA 登録施設','fasilitas EPA','cơ sở do EPA ghi nhận','สถานประกอบการในทะเบียน EPA'],
};
const synonyms = {'起環境事件':'件環境事件','筆污染事件':'件環境事件','筆罰款紀錄':'筆罰款','筆美國廠區登記':'座美國廠區','筆 EPA 廠區登記':'座 EPA 廠區'};
function quantity(locale,n,unit){
  const word=unit==='records' ? records[locale] : words[locale][unit];
  if(locale==='en') return n+' '+word[Number(n.replaceAll(',',''))===1 ? 0 : 1];
  return n+(locale==='ja' ? '' : ' ')+word;
}
export function translateTemplate(source,locale) {
  if(!words[locale]) return;
  if (source.includes(' · ')) {
    const sections = source.split(' · ').map(section => translateTemplate(section, locale));
    if (sections.every(Boolean)) return sections.join(' · ');
  }
  let match = source.match(/^([\d,]+)\s*筆（([^（）]*USD[^（）]*)）$/u);
  if (match) return quantity(locale, match[1], 'records') + ' (' + match[2] + ')';
  match = source.match(/^([\d,]+)\s+(.+)$/u);
  if (match) {
    const label = labels[synonyms[match[2]] || match[2]];
    const singular = Number(match[1].replaceAll(',', '')) === 1;
    const index = {en:singular ? 0 : 1, ja:2, id:3, vi:4, th:5}[locale];
    if (label) return match[1] + (locale === 'ja' ? '' : ' ') + label[index];
  }
  match = source.match(/^顯示 ([\d,]+) \/ ([\d,]+) 筆$/u);
  if (match) {
    const [,n,total] = match;
    return { en:'Showing '+n+' of '+total, ja:total+'件中'+n+'件を表示', id:'Menampilkan '+n+' dari '+total,
      vi:'Hiển thị '+n+' trên '+total, th:'แสดง '+n+' จาก '+total+' รายการ' }[locale];
  }
  let m=source.match(/^(?:「(.*?)」 · )?([\d,]+)\s*(件事件|家企業|筆結果)$/u);
  if(m) return (m[1] ? '“'+m[1]+'” · ' : '')+quantity(locale,m[2],units[m[3]]);
  m=source.match(/^在地圖查看這 ([\d,]+) (筆廠區|起事件)(.*)$/u);
  if(m){
    const n=quantity(locale,m[1],units[m[2]]);
    return {en:'View '+n+' on the map',ja:n+'を地図で見る',id:'Lihat '+n+' di peta',vi:'Xem '+n+' trên bản đồ',th:'ดู '+n+' บนแผนที่'}[locale]+m[3];
  }
  m=source.match(/^第 (\d+) 頁／共 (\d+) 頁$/u);
  if(m) return {en:'Page '+m[1]+' of '+m[2],ja:m[1]+'／'+m[2]+'ページ',id:'Halaman '+m[1]+' dari '+m[2],vi:'Trang '+m[1]+' / '+m[2],th:'หน้า '+m[1]+' จาก '+m[2]}[locale];
}
