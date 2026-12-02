import { useState } from 'react';
import FilterSelect from './FilterSelect';
import styles from '../styles/AnnualEmissions.module.css';

const sampleDates = ['2023-07-18 / 08-28', '2024-01-11', '2024-07-19', '2025-01-09 / 01-10', '2025-07-03', '2026-01-15'];

export default function KumamotoWater({ data }) {
  const [index, setIndex] = useState(data.rounds.length - 1);
  const round = data.rounds[index];
  const table = (start, end) => <div className={styles.scroller} tabIndex={0} role="region" aria-label="坪井川採樣結果">
    <table><thead><tr><th scope="col">測項</th><th scope="col">單位</th><th scope="col">高橋（上游）</th><th scope="col">上代橋（下游）</th></tr></thead>
      <tbody>{data.names.slice(start, end).map((name, i) => <tr key={name}><th scope="row">{name}</th><td>{start+i < 29 ? 'mg/L' : 'ng/L'}</td>
        {round.values[start+i].map((v,j) => <td key={j} translate="no">{v ?? '—'}</td>)}</tr>)}</tbody>
    </table></div>;
  return <section id="river-samples" className={styles.section}><h2>坪井川上下游水質</h2>
    <p>熊本市在河川上、下游採樣。這些數值反映採樣地點當天的河水狀況，無法單獨用來判定污染來源。</p>
    <label className={styles.year}>採樣日期 <FilterSelect value={index} onChange={e => setIndex(Number(e.target.value))}>
      {data.rounds.map((r,i) => <option key={r.month} value={i}>{sampleDates[i]}</option>)}
    </FilterSelect></label>
    {round.month === '2023-07' && <p className={styles.note}>草滅淨與殺丹於 8 月 28 日採樣，其餘測項為 7 月 18 日。</p>}
    {round.month === '2025-01' && <p className={styles.note}>上游於 1 月 10 日採樣，下游於 1 月 9 日及 10 日採樣。</p>}
    {table(29, round.values.length)}
    <details><summary>查看其他水質測項</summary>{table(0, 29)}</details>
    <p className={styles.note}>「&lt;」表示低於報告下限，ND 表示未檢出，橫線表示原表沒有測值。合計值照錄市府原表。</p>
    <a href={round.source}>當期市府採樣原表（PDF）</a>
  </section>;
}
