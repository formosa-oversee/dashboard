import { useState } from 'react';
import Link from 'next/link';
import { nextRecord } from '../lib/record-navigation';
import { programInfo, RECORD_KINDS } from '../lib/echo-programs';
import styles from '../styles/Records.module.css';

export function epaRecord(v) {
  return { ...v, caseNumber: v.violationId || null,
    type: v.violationTypeDesc || v.violationType || v.description || 'EPA 紀錄', program:v.program || 'CWA' };
}

export default function EpaRecordList({ records, companyId, facilities, origin, currentPath, singleFacility = false }) {
  const [limit, setLimit] = useState(15);
  const lookup = new Map(facilities.map(f => [f.facilityId, f]));
  return <div>
    <p className={styles.fine}>顯示 {Math.min(limit,records.length)} / {records.length.toLocaleString()} 筆</p>
    {records.slice(0,limit).map((record,index) => {
      const facility = lookup.get(record.facilityId);
      const fields = [
        ['案件編號',record.caseNumber],['違規代碼',record.violationCode],['廠區',record.plantSite],['主管機關層級',record.agencyType],
        ['污染物',record.parameterDesc],['污染物代碼',record.parameterCode],
        ['許可限值',record.limitValue],['申報值',record.dmrValue],['單位',record.standardUnit],
        ['超標百分比（%）',record.exceedencePct],['監測期結束',record.monitoringPeriodEndDate || record.monitoringPeriodEnd],['接收日期',record.valueReceivedDate],
        ['結束日期',record.endDate],['預定日期',record.scheduleDate],['實際日期',record.actualDate],['描述',record.description],
        ['逾期天數',record.daysLate],['不合規判定',record.rncDetectionDesc],['認定日期',record.rncDetectionDate],
        ['解除說明',record.rncResolutionDesc],['解除日期',record.rncResolutionDate],['備註',record.comment],['狀態',record.status],['資料來源',record.source],
      ].filter(([,value]) => value != null && value !== '' && value !== 'N/A');
      const external = record.sourceUrl || facility?.echo?.dfrUrl;
      return <article className={styles.row} key={(record.caseNumber || '') + '-' + index}>
        <p className={styles.meta}>{[record.date && record.date !== 'N/A' ? record.date : '日期未載明',programInfo(record.program).label,RECORD_KINDS[record.kind]].filter(Boolean).join(' · ')}</p>
        <h3 className={styles.itemTitle}>{record.type}</h3>
        {!singleFacility && facility && <Link className={styles.action} href={nextRecord('/companies/' + companyId + '/facilities/' + facility.facilityId, currentPath + '#epa', origin)}>{facility.name}</Link>}
        {record.penaltyUSD > 0 && <p>罰款 US${record.penaltyUSD.toLocaleString()}</p>}
        {external && <p><a className={styles.action} href={external} rel="noreferrer" target="_blank">{record.sourceUrl ? '案件原始紀錄' : 'EPA 廠區原始檔'} ↗</a></p>}
        {fields.length > 0 && <details><summary>展開案件欄位</summary>
          <dl className={styles.ledger}>{fields.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </details>}
      </article>;
    })}
    {limit < records.length && <button className={styles.back} type="button" onClick={() => setLimit(count => count + 15)}>再顯示 {Math.min(15,records.length-limit)} 筆 ↓</button>}
  </div>;
}
