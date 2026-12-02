import { useMemo, useRef, useEffect } from 'react';
import Link from 'next/link';
import { FiX } from 'react-icons/fi';
import AtlasCanvas from './AtlasCanvas';
import { mapSites, matches } from '../lib/atlas-sites';
import { withOrigin } from '../lib/record-navigation';
import { EVENT_TYPES, EVENT_STATUSES, LOCATION_PRECISIONS } from '../lib/news-labels';
import styles from '../styles/Atlas.module.css';

export default function PollutionMap({facilities,eventPoints,showFacilities,showEvents,flyToTarget,onViewport,origin,selected,onSelect,onCountry}) {
  const sites=useMemo(()=>mapSites(showFacilities ? facilities : [],showEvents ? eventPoints : []),[facilities,eventPoints,showFacilities,showEvents]);
  const active=sites.filter(s=>matches(s,selected));
  const points=active.flatMap(s=>s.points);
  const plants=active.flatMap(s=>s.facilities);
  const items=[...new Map(points.flatMap(p=>p.items).map(i=>[i.eventId,i])).values()];
  items.sort((a,b)=>Number(selected==='e:'+b.eventId)-Number(selected==='e:'+a.eventId));
  plants.sort((a,b)=>Number(selected==='f:'+b.companyId+'/'+b.facilityId)-Number(selected==='f:'+a.companyId+'/'+a.facilityId));
  const names=[...new Set([...points.flatMap(p=>p.items.map(i=>i.plantSite)),...plants.map(f=>[f.city,f.state].filter(Boolean).join(', '))])].filter(Boolean);
  const heading=useRef(null);
  useEffect(()=>{if(selected && heading.current) heading.current.focus({preventScroll:true})},[selected]);
  return <>
    <AtlasCanvas sites={sites} target={flyToTarget} selected={selected} onSelect={onSelect} onCountry={onCountry} onViewport={onViewport}/>
    {active.length>0 && <section className={styles.selection} aria-label="所選地點">
      <div className={styles.cardHead}><h3 ref={heading} tabIndex={-1}>{names.join('、') || '所選地點'}</h3>
        <button type="button" aria-label="關閉地點資料" onClick={e=>{e.currentTarget.closest('section').parentElement.querySelector('[tabindex="0"]')?.focus({preventScroll:true});onSelect('')}}><FiX/></button></div>
      <div className={styles.cardRows}>
        {items.map(item=><div key={item.eventId}><small>{item.period} · {LOCATION_PRECISIONS[item.precision]?.label}</small>
          <Link href={withOrigin('/events/'+item.eventId,origin)}>{item.title}</Link>
          <p>{EVENT_TYPES[item.type]?.label} · {EVENT_STATUSES[item.status]?.label}</p>
          <p>{item.companies.map(c=><Link className={styles.inline} key={c.code} href={withOrigin('/companies/tw-'+c.code,origin,item.eventId)}>{c.short} {c.code}</Link>)}</p></div>)}
        {plants.map(f=><div key={f.companyId+'/'+f.facilityId}><small>EPA · {f.facilityId}</small>
          <Link href={withOrigin('/companies/'+f.companyId+'/facilities/'+f.facilityId,origin)}>{f.name}</Link>
          <p>{f.companyName} · {f.violationCount} 筆違規紀錄</p>
          {f.latestViolationDate && <p>最近紀錄　{f.latestViolationDate}</p>}
          {f.topViolationType && <p>{f.topViolationType}</p>}
          {f.programs && <p>{Object.entries({air:'空氣',water:'水污染',waste:'廢棄物',toxics:'毒化物'}).filter(([key])=>f.programs[key]).map(([,label])=>label).join('、')}</p>}
        </div>)}
        {points.flatMap(p=>p.echoFacilities).filter((f,i,all)=>!plants.some(x=>x.companyId===f.companyId && x.facilityId===f.facilityId) && all.findIndex(x=>x.facilityId===f.facilityId)===i)
          .map(f=><div key={f.companyId+'/'+f.facilityId}><small>鄰近 EPA 廠區</small><Link href={withOrigin('/companies/'+f.companyId+'/facilities/'+f.facilityId,origin)}>{f.name}</Link></div>)}
      </div>
    </section>}
  </>;
}
