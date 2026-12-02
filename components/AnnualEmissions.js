import { useState } from 'react';
import Link from 'next/link';
import { currentLocale } from '../lib/language';
import FilterSelect from './FilterSelect';
import styles from '../styles/AnnualEmissions.module.css';

export default function AnnualEmissions({ annual, sources }) {
  const years = Object.keys(annual).sort((a, b) => Number(b) - Number(a));
  const [choice, setSelected] = useState(years[0]);
  const selected = annual[choice] ? choice : years[0];
  const { tri, ghg } = annual[selected];
  const format = new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 12 });
  const quantity = n => n == null ? '—' : format.format(n);
  return <section id="annual-emissions" className={styles.section}>
    <h2>逐年排放申報</h2>
    <p>這裡列出廠區向美國 EPA 申報的排放量。違規與處分另列於案件紀錄。</p>
    <label className={styles.year}>申報年度 <FilterSelect value={selected} onChange={e => setSelected(e.target.value)}>
      {years.map(y => <option value={y} key={y}>{y}</option>)}
    </FilterSelect></label>
    {ghg && <div className={styles.gas}><h3>直接溫室氣體排放</h3>
      <p><strong>{quantity(ghg.tonnesCO2e)}</strong> 公噸 CO₂e</p>
      <a href={sources.ghg} target="_blank" rel="noreferrer">EPA 溫室氣體申報資料</a>
      <p className={styles.note}>GHGRP ID <span translate="no">{ghg.facilityId}</span></p>
    </div>}
    {tri && <div><h3>化學物質廠內排放</h3>
      <p className={styles.note}>每列是一份 TRI 申報。廠內總量包含空氣、水及其他廠內排放途徑。各列依來源使用磅（lb）或公克（g）。</p>
      <div className={styles.scroller} tabIndex={0} role="region" aria-label="各化學物質申報明細">
        <table><thead><tr><th scope="col">化學物質</th><th scope="col">單位</th><th scope="col">逸散至空氣</th>
          <th scope="col">煙道排放</th><th scope="col">排入水體</th><th scope="col">廠內總量</th></tr></thead>
          <tbody>{tri.map(([name, chemical, unit, form, plant, document, fugitive, stack, water, total]) =>
            <tr key={document}><th scope="row"><details><summary>{name}</summary>
              <small translate="no">{name}<br/>TRI ID {plant}<br/>{chemical} · {document} · Form {form}</small>
            </details></th><td>{unit === 'Grams' ? 'g' : 'lb'}</td>
              {[fugitive, stack, water, total].map((n, i) => <td key={i}>{quantity(n)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className={styles.note}>「—」表示該欄未提供數量。Form A 只申報符合門檻，零排放以 0 顯示。</p>
      <a href={sources.triFile.replace('{year}', selected)} target="_blank" rel="noreferrer">下載當年 EPA 原始資料（CSV）</a>
    </div>}
    <Link className={styles.all} href="/emissions">所有廠區的排放申報 →</Link>
  </section>;
}
