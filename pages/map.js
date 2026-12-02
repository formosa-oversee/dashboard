import IndexedTab from '../components/IndexedTab';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEdition } from '../lib/edition';
import { recordOrigin, withOrigin } from '../lib/record-navigation';
import PlaceSearch, { updatePlaceQuery } from '../components/PlaceSearch';
import styles from '../styles/Atlas.module.css';
import Head from 'next/head';
import { Box, Text, VStack, Center, Spinner, Tabs, TabList, TabPanels, TabPanel } from '@chakra-ui/react';
import Layout from '../components/Layout';
import FilterSelect from '../components/FilterSelect';
import CompanyMultiSelect from '../components/CompanyMultiSelect';
import { getMapData, getMapEvents } from '../lib/gcs-api-server';
import { FiMaximize2, FiMapPin } from 'react-icons/fi';
import { facilityMatches, eventMatches } from '../lib/place-records';
import { POLLUTION_LEVELS } from '../lib/pollution-scale';
import { PRECISION_ORDER } from '../lib/news-labels';

// The static export includes the record index; load the canvas only in the browser.
const PollutionMap = dynamic(() => import('../components/PollutionMap'), {
  ssr: false,
  loading: () => (
    <Center h="100%" bg="gray.50">
      <VStack spacing={3}>
        <Spinner size="lg" color="green.500" thickness="3px" />
        <Text color="gray.500" fontSize="sm">載入地圖中…</Text>
      </VStack>
    </Center>
  ),
});

const NEWS_SPEC_URL = 'https://github.com/formosa-oversee/dashboard/blob/main/docs/pollution-news-spec.md';

// 地區視角共用於一般與劇院模式。
const VIEWS = [
  { key: 'us', label: '美國', target: { lat: 39.5, lng: -98.35, zoom: 4 } },
  { key: 'asia', label: '亞洲', target: { bounds: [[-6, 98], [40, 136]] } },
  { key: 'europe', label: '歐洲', target: { bounds: [[43, -2], [61, 18]] } },
  { key: 'world', label: '全部', target: { bounds: [[-16, -173], [66, 145]] } },
];

// 點選事件時的縮放：定位越粗，拉得越遠，免得把城鎮中心看成廠址
const PRECISION_ZOOM = { facility: 12, 'industrial-park': 12, city: 10, region: 7 };

// 選公司後框住結果時的最大縮放：只有一個點也停在城市尺度
const COMPANY_FIT_MAX_ZOOM = 9;

// EPA 資料只有公司全名，篩選選單裡去掉「股份有限公司」比較好讀
const trimCompanyName = (name = '') => name.replace(/股份有限公司$/, '');

function Layers({showFacilities,setShowFacilities,showEvents,setShowEvents}) {
  return <div className={styles.layers}>
    <label><input type="checkbox" checked={showEvents} onChange={e=>setShowEvents(e.target.checked)}/>污染事件</label>
    <label><input type="checkbox" checked={showFacilities} onChange={e=>setShowFacilities(e.target.checked)}/>美國 EPA 廠區</label>
  </div>;
}
function RegionViews({region,onView}) {
  return <div className={styles.views} role="group" aria-label="地圖視角">{[VIEWS[3],VIEWS[1],VIEWS[0],VIEWS[2]].map(v=>
    <button type="button" key={v.key} aria-pressed={v.key===region} onClick={()=>onView(v)}>{v.key==='world' ? '全球' : v.label}</button>)}</div>;
}
export default function MapPage({ facilities, unmappedFacilities, summary, eventPoints, eventSummary }) {
  const router = useRouter();
  const edition = useEdition();
  const q = router.query;
  const scope = q.scope === 'violations' ? 'violations' : 'all';
  const stateFilter = typeof q.state === 'string' ? q.state : 'all';
  const showFacilities = q.facilities !== '0';
  const showEvents = q.events !== '0';
  const country = typeof q.country === 'string' ? q.country : '';
  const search = typeof q.q === 'string' ? q.q : '';
  const term = search.trim().toLowerCase();
  const selected = typeof q.pick === 'string' ? q.pick : '';
  const companiesParam = typeof q.companies === 'string' ? q.companies : '';
  const companyCodes = useMemo(() => companiesParam.split(',').filter(Boolean), [companiesParam]);
  const [flyToTarget, setFlyToTarget] = useState(null);
  const [viewport, setViewport] = useState(null);
  const mapPath = new URL(router.asPath, 'https://local.invalid');
  if (viewport) mapPath.searchParams.set('camera', viewport);
  const origin = mapPath.pathname + mapPath.search;
  const previous = recordOrigin(q.from);
  const tab = q.list || (edition === 'company' ? 'facilities' : 'events');
  const patch = changes => updatePlaceQuery(router, changes);
  const changeScope = changes => patch({camera:'',region:'',pick:'',...changes});
  const setShowFacilities = show => patch({facilities:show ? '' : '0'});
  const setShowEvents = show => patch({events:show ? '' : '0'});
  const mapRef = useRef(null);
  const theaterButton = useRef(null);
  const closeButton = useRef(null);
  // 劇院模式：地圖撐滿整個視窗（蓋過導覽列），Esc 離開；支援的瀏覽器可再切成真正的全螢幕
  const [theater, setTheater] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [canFullscreen, setCanFullscreen] = useState(false);

  useEffect(() => {
    setCanFullscreen(Boolean(document.fullscreenEnabled));
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!theater) return undefined;
    closeButton.current?.focus();
    const onKey = e => {
      if (e.key === 'Escape' && !document.fullscreenElement) setTheater(false);
      if (e.key !== 'Tab') return;
      const items = Array.from(mapRef.current?.querySelectorAll('button, input, a[href], [tabindex="0"]') || [])
        .filter(el => !el.disabled && el.getBoundingClientRect().width > 0);
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
      theaterButton.current?.focus({preventScroll:true});
    };
  }, [theater]);

  // Fullscreen and theater both change the available map area.
  useEffect(() => {
    const raf = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    return () => cancelAnimationFrame(raf);
  }, [theater, fullscreen]);

  const exitTheater = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    setTheater(false);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else mapRef.current?.requestFullscreen?.();
  };

  // 手機版清單在地圖下方，點清單後要捲回地圖才看得到移動
  const flyTo = (target) => {
    setFlyToTarget({ ...target, nonce: Date.now() });
    if (theater) return;
    const rect = mapRef.current?.getBoundingClientRect();
    if (rect && (rect.top < 0 || rect.bottom > window.innerHeight)) {
      mapRef.current.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
    }
  };

  // 公司篩選的選項：EPA 廠區的公司與事件掛到的公司合併；名稱優先用事件資料裡的簡稱
  const companyOptions = useMemo(() => {
    const byCode = new Map();
    const entry = (code) => {
      if (!byCode.has(code)) byCode.set(code, { code, short: '', name: '', facilityCount: 0, eventIds: new Set() });
      return byCode.get(code);
    };
    facilities.forEach((f) => {
      const c = entry(f.companyCode);
      c.name = f.companyName;
      c.facilityCount += 1;
    });
    eventPoints.forEach((point) => point.items.forEach((item) => item.companies.forEach((company) => {
      const c = entry(company.code);
      c.short = company.short;
      c.eventIds.add(item.eventId);
    })));
    return [...byCode.values()]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((c) => ({
        code: c.code,
        label: c.short || trimCompanyName(c.name),
        name: c.name,
        hint: [
          c.facilityCount > 0 && `EPA 廠區 ${c.facilityCount} 座`,
          c.eventIds.size > 0 && `污染事件 ${c.eventIds.size} 個`,
        ].filter(Boolean).join(' · '),
      }));
  }, [facilities, eventPoints]);

  const companySet = useMemo(() => new Set(companyCodes), [companyCodes]);

  // 事件可能掛在多家公司，只要有一家被選就顯示；同座標剩下的事件重新決定標記精度（取最粗）
  const countries = useMemo(() => [...new Set(['美國', ...eventPoints.flatMap(p => p.items.map(i => i.country).filter(Boolean))])].sort((a,b) => a.localeCompare(b,'zh-Hant')), [eventPoints]);
  const visibleEventPoints = useMemo(() => {
    if (companySet.size === 0 && !country && !term) return eventPoints;
    const matched = new Set();
    if (term) eventPoints.forEach(point=>point.items.forEach(item=>{
      if ((!country || item.country===country) && eventMatches(item.title,[item.plantSite],item.companies,term)) matched.add(item.eventId);
    }));
    return eventPoints
      .map((point) => {
        const items = point.items.filter(item => (!term || matched.has(item.eventId)) && (!country || item.country === country) && (!companySet.size || item.companies.some(c => companySet.has(c.code))));
        if (items.length === 0) return null;
        const precision = items.reduce(
          (coarsest, item) => (PRECISION_ORDER.indexOf(item.precision) > PRECISION_ORDER.indexOf(coarsest) ? item.precision : coarsest),
          'facility'
        );
        return { ...point, items, precision };
      })
      .filter(Boolean);
  }, [eventPoints, companySet, country, term]);

  // 地圖上一個座標一個標記；清單要一個事件一列，所以從標記反推回事件，地點各自保留
  const eventList = useMemo(() => {
    const byId = new Map();
    visibleEventPoints.forEach((point) => {
      point.items.forEach((item) => {
        if (!byId.has(item.eventId)) {
          byId.set(item.eventId, { id: item.eventId, title: item.title, period: item.period, dateStart: item.dateStart, companies: item.companies, locations: [] });
        }
        byId.get(item.eventId).locations.push({ lat: point.lat, lng: point.lng, precision: item.precision, plantSite: item.plantSite });
      });
    });
    return [...byId.values()].sort((a, b) => String(b.dateStart).localeCompare(String(a.dateStart)));
  }, [visibleEventPoints]);

  // 州別選單：附上各州廠區數，方便判斷哪些州值得看
  const stateOptions = useMemo(() => {
    const counts = {};
    facilities.forEach((f) => {
      const key = f.state || '未知';
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [facilities]);

  const facilityRows = useMemo(() => {
    return [...facilities,...unmappedFacilities].filter((f) => {
      if (country && country !== '美國') return false;
      if (term && !facilityMatches(f,term)) return false;
      if (scope === 'violations' && f.violationCount === 0) return false;
      if (stateFilter !== 'all' && (f.state || '未知') !== stateFilter) return false;
      if (companySet.size > 0 && !companySet.has(f.companyCode)) return false;
      return true;
    });
  }, [facilities, unmappedFacilities, scope, stateFilter, companySet, country, term]);
  const visibleFacilities = useMemo(()=>facilityRows.filter(f=>Number.isFinite(f.lat)),[facilityRows]);

  // Respect restored camera coordinates before selecting an edition's opening region.
  // Reframing is driven by geography/company selection; changing a legend layer keeps the current view.
  const region = q.region || (edition === 'company' ? 'us' : 'world');
  useEffect(() => {
    if (!router.isReady) return;
    const coords = typeof q.camera === 'string' ? q.camera.split(',').map(Number) : [];
    if (coords.length === 3 && coords.every(Number.isFinite) && Math.abs(coords[0]) <= 85 && Math.abs(coords[1]) <= 180 && coords[2] >= 0 && coords[2] <= 19) {
      setFlyToTarget({lat:coords[0],lng:coords[1],zoom:coords[2],immediate:true});
      return;
    }
    if (q.region && VIEWS.some(v => v.key === region)) {
      setFlyToTarget({...VIEWS.find(v => v.key === region).target,immediate:true});
      return;
    }
    if (country || companySet.size || term || stateFilter !== 'all' || scope !== 'all') {
      const bounds = [...(showFacilities ? visibleFacilities.map(f => [f.lat,f.lng]) : []),
        ...(showEvents ? visibleEventPoints.map(p => [p.lat,p.lng]) : [])];
      if (bounds.length) { setFlyToTarget({bounds,maxZoom:COMPANY_FIT_MAX_ZOOM,immediate:true}); return; }
    }
    const preset = VIEWS.find(v => v.key === region) || VIEWS[0];
    setFlyToTarget({...preset.target, immediate:true});
  }, [router.isReady, companiesParam, country, term, stateFilter, scope, region, q.region, edition]);
  // Keep camera movement shareable without feeding every map moveend back into flyTo.
  useEffect(() => {
    if (!viewport || !router.isReady) return;
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      if (url.pathname !== '/map' || url.searchParams.get('camera') === viewport) return;
      url.searchParams.set('camera', viewport);
      router.replace(url.pathname + url.search + url.hash, undefined, {shallow:true, scroll:false});
    }, 280);
    const cancel = () => window.clearTimeout(timer);
    // A detail link can start loading while the camera is settling after popup auto-pan.
    // A pending shallow replace must never cancel that navigation.
    router.events.on('routeChangeStart', cancel);
    return () => { cancel(); router.events.off('routeChangeStart', cancel); };
  }, [viewport, router.isReady, router.events]);
  const changeView = view => {
    patch({region:view.key,camera:'',pick:''});
    setFlyToTarget({ ...view.target, nonce:Date.now() });
  };
  const visibleViolationCount = useMemo(
    () => visibleFacilities.reduce((sum, f) => sum + f.violationCount, 0),
    [visibleFacilities]
  );

  const focusFacility = facility => {
    patch({facilities:'',pick:'f:'+facility.companyId+'/'+facility.facilityId});
    flyTo({lat:facility.lat,lng:facility.lng,zoom:12});
  };

  // 一個事件有多個地點（例：2009 EPA/DOJ 和解在 Point Comfort 與 Baton Rouge）時框住全部地點
  const focusEvent = (event) => {
    patch({events:'',pick:'e:'+event.id});
    if (event.locations.length > 1) {
      flyTo({ bounds: event.locations.map((l) => [l.lat, l.lng]) });
    } else {
      const [l] = event.locations;
      flyTo({ lat: l.lat, lng: l.lng, zoom: PRECISION_ZOOM[l.precision] ?? 9 });
    }
  };

  return (
    <Layout>
      <Head>
        <title>污染地圖 - Formosa Oversee</title>
        <meta
          name="description"
          content="以地圖呈現台灣上市公司在美國廠區的 EPA 環境違規分布，以及在各國的污染事件"
        />
      </Head>

      <div className={styles.page}>
        <header className={styles.top}>
          <div><h1>污染地圖</h1><p>{eventSummary.countryCount} 個國家與地區 · {eventSummary.eventCount} 起環境事件 · {summary.facilityTotal} 筆美國廠區登記</p></div>
          <Link className={styles.link} href={previous?.href || '/places'}>{previous?.label || '以地點清單瀏覽'} →</Link>
        </header>
        <div className={styles.bar}>
          <PlaceSearch className={styles.search} value={search} label="搜尋地點、廠名或事件" onChange={q=>changeScope({q})}/>
          <label className={styles.field}>地點
            <FilterSelect value={country} onChange={e=>changeScope({country:e.target.value})}>
              <option value="">所有國家或地區</option>{countries.map(c=><option key={c} value={c}>{c}</option>)}
            </FilterSelect>
          </label>
        </div>
        <details className={styles.disclosure}>
          <summary>圖層與篩選{companyCodes.length>0 && ' · '+companyCodes.length+' 家企業'}{stateFilter!=='all' && ' · '+stateFilter}{scope==='violations' && ' · 僅有違規'}</summary>
          <Layers {...{showFacilities,setShowFacilities,showEvents,setShowEvents}}/>
          <div className={styles.filters}>
            <div className={styles.field}>公司 <CompanyMultiSelect options={companyOptions} value={companyCodes} onChange={codes => changeScope({companies:codes.join(',')})} /></div>
            <label className={styles.field}>EPA 廠區<FilterSelect value={scope} disabled={!showFacilities} onChange={e => changeScope({scope:e.target.value==='all'?'':e.target.value})}>
              <option value="all">全部廠區</option><option value="violations">僅有違規</option></FilterSelect></label>
            <label className={styles.field}>州別<FilterSelect value={stateFilter} disabled={!showFacilities} onChange={e => changeScope({state:e.target.value==='all'?'':e.target.value})}>
              <option value="all">全部州別（{stateOptions.length}）</option>{stateOptions.map(([state,count]) => <option value={state} key={state}>{state}（{count} 座）</option>)}</FilterSelect></label>
          </div>
          <p className={styles.summary} role="status">{eventList.length} 起事件 · {visibleFacilities.length} 座 EPA 廠區 · {visibleViolationCount.toLocaleString()} 筆 EPA 違規</p>
        </details>
        {!showFacilities && !showEvents && <p role="status" className={styles.note}>目前已隱藏地圖標記。勾選圖層即可查看位置。</p>}
        <div className={styles.sheet}>
          <div>
            <Box
              ref={mapRef}
              position={theater ? 'fixed' : 'relative'}
              inset={theater ? 0 : undefined}
              zIndex={theater ? 1400 : undefined}
              bg="white"
              h={theater ? '100dvh' : { base: 'clamp(350px, 53svh, 510px)', lg: 'clamp(480px, 65svh, 730px)' }}
              borderRadius={0}
              overflow="hidden"
              borderWidth={theater ? 0 : '1px'}
              borderColor="gray.200"
              shadow="none"
              role={theater ? 'dialog' : undefined}
              aria-modal={theater || undefined}
              aria-label={theater ? '污染地圖（劇院模式）' : undefined}
            >
              <div className={styles.mapTop}>
                <RegionViews region={q.region || (country || term || companyCodes.length ? '' : region)} onView={changeView}/>
                {theater ? <div>{canFullscreen && <button onClick={toggleFullscreen}>{fullscreen ? '結束全螢幕' : '全螢幕'}</button>}
                  <button ref={closeButton} onClick={exitTheater}>離開（Esc）</button></div> :
                  <button ref={theaterButton} aria-label="展開地圖" title="展開地圖" onClick={()=>setTheater(true)}><FiMaximize2/></button>}
              </div>
              {theater && <div className={styles.theaterLayers}><Layers {...{showFacilities,setShowFacilities,showEvents,setShowEvents}}/></div>}
              <PollutionMap
                facilities={visibleFacilities}
                eventPoints={visibleEventPoints}
                showFacilities={showFacilities}
                showEvents={showEvents}
                flyToTarget={flyToTarget}
                onViewport={setViewport}
                selected={selected}
                onSelect={pick=>patch({pick})}
                onCountry={name=>changeScope({country:name})}
                origin={origin}
              />
            </Box>
            <div className={styles.mapKey}><span><i className={styles.eventKey}/>環境事件</span><span><i className={styles.plantKey}/>EPA 廠區</span><span>點選標記查看紀錄</span></div>

          </div>
          <section className={styles.rail} aria-label="地圖紀錄">
            <h2>{search.trim() || country || '地圖紀錄'}</h2>
            <Tabs size="sm" variant="line" colorScheme="green" isLazy index={tab === 'facilities' ? 1 : 0} onChange={i => patch(i ? {list:'facilities',facilities:'',pick:''} : {list:'events',events:'',pick:''})}>
              <TabList><IndexedTab index={0}>環境事件（{eventList.length}）</IndexedTab><IndexedTab index={1}>EPA 廠區（{facilityRows.length}）</IndexedTab></TabList>
              <TabPanels>
                <TabPanel p={0}>
                  {!eventList.length && <p className={styles.meta}>目前篩選範圍內沒有已收錄的事件。</p>}
                  <Box as="ul" maxH={{base:'28rem',lg:'60svh'}} overflowY="auto">
                    {eventList.map(e => <li key={e.id} data-selected={selected==='e:'+e.id}>
                      <span className={styles.meta}>{e.period}</span>
                      <Link className={styles.railTitle} href={withOrigin('/events/'+e.id, origin)}>{e.title}</Link>
                      <p className={styles.meta}>{e.companies.map(c => c.short).join('、')} · {e.locations.map(l => l.plantSite).join('、')}</p>
                      <button className={styles.locate} onClick={() => focusEvent(e)}><FiMapPin/>地圖定位</button>
                    </li>)}
                  </Box>
                </TabPanel>
                <TabPanel p={0}>
                  {facilityRows.length>visibleFacilities.length && <p className={styles.meta}>{visibleFacilities.length} 筆有座標，另有 {facilityRows.length-visibleFacilities.length} 筆可由清單閱讀。</p>}
                  {!facilityRows.length && <p className={styles.meta}>目前篩選範圍內沒有 EPA 廠區登記。</p>}
                  <Box as="ul" maxH={{base:'28rem',lg:'60svh'}} overflowY="auto">
                    {facilityRows.map(f => <li key={f.companyId+'-'+f.facilityId} data-selected={selected==='f:'+f.companyId+'/'+f.facilityId}>
                      <span className={styles.meta}>{f.city} · {f.state} · {f.facilityId}</span>
                      <Link className={styles.railTitle} href={withOrigin('/companies/'+f.companyId+'/facilities/'+f.facilityId, origin)}>{f.name}</Link>
                      <p className={styles.meta}>{f.companyName} · {f.violationCount.toLocaleString()} 筆 EPA 違規</p>
                      {Number.isFinite(f.lat) ? <button className={styles.locate} onClick={() => focusFacility(f)}><FiMapPin/>地圖定位</button> : <small>尚無座標</small>}
                    </li>)}
                  </Box>
                </TabPanel>
              </TabPanels>
            </Tabs>
          </section>
        </div>
        <div className={styles.methods}>
            <details className={styles.details}>
              <summary>圖例、定位精度與資料來源</summary>
              <p>菱形標示事件，空心菱形只定位到城鎮或地區；工業區的虛線圈僅示意範圍。單一地點的菱形數字是事件筆數，圓形數字是鄰近位置數，點選即可放大。</p>
              <p>EPA 廠區以圓點的大小與深淺區分違規筆數。</p><div className={styles.legend}>{POLLUTION_LEVELS.map(level=><span key={level.key}><i style={{background:level.color}}/>{level.label}</span>)}</div>
              <p>區域底圖採用 Natural Earth 公共領域圖資。放大後顯示街道底圖。</p>
              <p className={styles.note}>{summary.facilityTotal} 座 EPA 廠區中，{summary.unmappedCount} 座缺少座標。已定位的 {summary.mappedCount} 座中有 {summary.coarseCoordinateCount} 座精度較粗，誤差可達 100 公尺以上。各廠區詳情頁列有原始精度。</p>
              <p className={styles.note}>美國事件使用同址 EPA 廠區的座標。工業區、城鎮或地區層級的定位針用來辨認區位。<a className={styles.link} href={NEWS_SPEC_URL} target="_blank" rel="noreferrer">事件收錄規格 ↗</a></p>
            </details>
            <details className={styles.details}><summary>地圖資料涵蓋範圍</summary>
              <div className={styles.stats}>
                <div><h3>全球環境事件</h3><p>{eventSummary.eventCount} 起事件 · {eventSummary.mappedLocationCount} 個地點</p><p className={styles.note}>{eventSummary.countryCount} 個國家，涉及 {eventSummary.companyCount} 家台灣上市公司。{eventSummary.locationTotal > eventSummary.mappedLocationCount && `另有 ${eventSummary.locationTotal - eventSummary.mappedLocationCount} 個事件地點尚無座標。`}</p></div>
                <div><h3>美國 EPA 廠區</h3><p>{summary.mappedCount} 座已定位 · {summary.stateCount} 州</p><p className={styles.note}>{summary.companyCount} 家上市公司，{summary.withViolationCount} 座已定位廠區有違規紀錄（占 {summary.mappedCount ? Math.round(summary.withViolationCount / summary.mappedCount * 100) : 0}%）。全庫 {summary.violationTotal.toLocaleString()} 筆 EPA 違規中，{summary.mappedViolationCount.toLocaleString()} 筆可歸屬至已定位廠區。</p></div>
              </div>
            </details>
        </div>
      </div>
    </Layout>
  );
}

export async function getStaticProps() {
  const { facilities, unmappedFacilities, summary } = getMapData();
  const { points: eventPoints, summary: eventSummary } = getMapEvents();

  return {
    props: { facilities, unmappedFacilities, summary, eventPoints, eventSummary },
  };
}
