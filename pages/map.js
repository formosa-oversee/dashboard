import IndexedTab from '../components/IndexedTab';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEdition } from '../lib/edition';
import { recordOrigin, withOrigin } from '../lib/record-navigation';
import { updatePlaceQuery } from '../components/PlaceSearch';
import styles from '../styles/Atlas.module.css';
import Head from 'next/head';
import { Box, Text, HStack, VStack, Wrap, WrapItem, Button, ButtonGroup, Center,
  Spinner, Icon, Checkbox, Tabs, TabList, TabPanels, TabPanel } from '@chakra-ui/react';
import { FaExpand, FaCompress, FaTimes } from 'react-icons/fa';
import Layout from '../components/Layout';
import FilterSelect from '../components/FilterSelect';
import CompanyMultiSelect from '../components/CompanyMultiSelect';
import { getMapData, getMapEvents } from '../lib/gcs-api-server';
import { POLLUTION_LEVELS } from '../lib/pollution-scale';
import { LOCATION_PRECISIONS, MAP_EVENT_COLOR, PRECISION_ORDER } from '../lib/news-labels';

// Leaflet 直接碰 window，靜態匯出時不能參與 SSR，只能在瀏覽器端載入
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
  { key: 'world', label: '全部', target: { bounds: [[-10, -125], [62, 140]] } },
];

// 點選事件時的縮放：定位越粗，拉得越遠，免得把城鎮中心看成廠址
const PRECISION_ZOOM = { facility: 12, 'industrial-park': 12, city: 10, region: 7 };

// 選公司後框住結果時的最大縮放：只有一個點也停在城市尺度
const COMPANY_FIT_MAX_ZOOM = 9;

// EPA 資料只有公司全名，篩選選單裡去掉「股份有限公司」比較好讀
const trimCompanyName = (name = '') => name.replace(/股份有限公司$/, '');

// 圖例用的定位針，與地圖上的 MapEventLayer 同一個外形
const PinGlyph = ({ hollow = false, count = null, ring = false }) => (
  <Box position="relative" w="24px" h="24px" flexShrink={0}>
    {ring && (
      <Box position="absolute" left="0" top="2px" w="24px" h="24px" borderRadius="full"
        borderWidth="1px" borderStyle="dashed" borderColor={MAP_EVENT_COLOR} bg="rgba(44,82,130,0.08)" />
    )}
    <svg width="18" height="24" viewBox="0 0 24 32" style={{ position: 'absolute', left: 3, top: 0 }} aria-hidden="true">
      <path d="M12 1.2C6.2 1.2 1.6 5.7 1.6 11.4c0 7.6 10.4 19.4 10.4 19.4s10.4-11.8 10.4-19.4C22.4 5.7 17.8 1.2 12 1.2z"
        fill={hollow ? '#ffffff' : MAP_EVENT_COLOR} stroke={hollow ? MAP_EVENT_COLOR : '#ffffff'} strokeWidth={hollow ? 2.2 : 1.5} />
      {count ? (
        <text x="12" y="15.2" textAnchor="middle" fontSize="11" fontWeight="700" fontFamily="sans-serif" fill="#ffffff">{count}</text>
      ) : (
        <circle cx="12" cy="11.3" r="3.6" fill={hollow ? MAP_EVENT_COLOR : '#ffffff'} />
      )}
    </svg>
  </Box>
);

const EventLegend = () => (
  <Wrap spacing={4} align="center">
    <WrapItem>
      <Text fontSize="sm" fontWeight="bold" color="gray.700">污染事件</Text>
    </WrapItem>
    <WrapItem><HStack spacing={1}><PinGlyph /><Text fontSize="xs" color="gray.600">廠區位置</Text></HStack></WrapItem>
    <WrapItem><HStack spacing={1}><PinGlyph ring /><Text fontSize="xs" color="gray.600">只定位到工業區（虛線圈僅示意）</Text></HStack></WrapItem>
    <WrapItem><HStack spacing={1}><PinGlyph hollow /><Text fontSize="xs" color="gray.600">只定位到城鎮或地區</Text></HStack></WrapItem>
    <WrapItem><HStack spacing={1}><PinGlyph count={2} /><Text fontSize="xs" color="gray.600">同一地點的事件數</Text></HStack></WrapItem>
    <WrapItem>
      <HStack spacing={1}>
        <Center w="20px" h="20px" borderRadius="full" bg={MAP_EVENT_COLOR} color="white" fontSize="10px" fontWeight="bold"
          borderWidth="2px" borderColor="white" boxShadow="0 0 0 3px rgba(44,82,130,0.25)">7</Center>
        <Text fontSize="xs" color="gray.600">鄰近多個地點（點選放大）</Text>
      </HStack>
    </WrapItem>
  </Wrap>
);

const Legend = () => (
  <Wrap spacing={4} align="center">
    <WrapItem>
      <Text fontSize="sm" fontWeight="bold" color="gray.700">EPA 違規筆數</Text>
    </WrapItem>
    {POLLUTION_LEVELS.map((level) => (
      <WrapItem key={level.key}>
        <HStack spacing={2}>
          <Box
            w={level.key === 'none' ? '8px' : '14px'}
            h={level.key === 'none' ? '8px' : '14px'}
            borderRadius="full"
            bg={level.color}
            borderWidth="1px"
            borderColor="white"
            boxShadow="0 0 0 1px rgba(0,0,0,0.15)"
          />
          <Text fontSize="xs" color="gray.600">{level.label}</Text>
        </HStack>
      </WrapItem>
    ))}
    <WrapItem>
      <Text fontSize="xs" color="gray.400">圓點大小亦隨違規筆數遞增</Text>
    </WrapItem>
  </Wrap>
);

// 圖層勾選與視角按鈕：頁面上與劇院模式的浮動工具列共用
const MapControls = ({ showFacilities, setShowFacilities, showEvents, setShowEvents, onView, size = 'sm' }) => (
  <Wrap spacing={4} align="center">
    <WrapItem>
      <HStack spacing={4}>
        <Checkbox colorScheme="green" isChecked={showFacilities} onChange={(e) => setShowFacilities(e.target.checked)}>
          <Text fontSize="sm">美國 EPA 廠區</Text>
        </Checkbox>
        <Checkbox colorScheme="blue" isChecked={showEvents} onChange={(e) => setShowEvents(e.target.checked)}>
          <Text fontSize="sm">污染事件</Text>
        </Checkbox>
      </HStack>
    </WrapItem>
    <WrapItem alignItems="center" gap={2}>
      <Text as="span" fontSize="xs" color="gray.600">視角</Text>
      <ButtonGroup aria-label="地圖視角" size={size} isAttached variant="field">
        {VIEWS.map((view) => (
          <Button key={view.key} onClick={() => onView(view)}>{view.label}</Button>
        ))}
      </ButtonGroup>
    </WrapItem>
  </Wrap>
);

export default function MapPage({ facilities, summary, eventPoints, eventSummary }) {
  const router = useRouter();
  const edition = useEdition();
  const q = router.query;
  const scope = q.scope === 'violations' ? 'violations' : 'all';
  const stateFilter = typeof q.state === 'string' ? q.state : 'all';
  const showFacilities = q.facilities !== '0';
  const showEvents = q.events !== '0';
  const country = typeof q.country === 'string' ? q.country : '';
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

  // Leaflet 只在 resize 時重新量容器尺寸（MapResizeHandler），切換模式後補發一次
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
      mapRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
    if (companySet.size === 0 && !country) return eventPoints;
    return eventPoints
      .map((point) => {
        const items = point.items.filter(item => (!country || item.country === country) && (!companySet.size || item.companies.some(c => companySet.has(c.code))));
        if (items.length === 0) return null;
        const precision = items.reduce(
          (coarsest, item) => (PRECISION_ORDER.indexOf(item.precision) > PRECISION_ORDER.indexOf(coarsest) ? item.precision : coarsest),
          'facility'
        );
        return { ...point, items, precision };
      })
      .filter(Boolean);
  }, [eventPoints, companySet, country]);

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

  const visibleFacilities = useMemo(() => {
    return facilities.filter((f) => {
      if (country && country !== '美國') return false;
      if (scope === 'violations' && f.violationCount === 0) return false;
      if (stateFilter !== 'all' && (f.state || '未知') !== stateFilter) return false;
      if (companySet.size > 0 && !companySet.has(f.companyCode)) return false;
      return true;
    });
  }, [facilities, scope, stateFilter, companySet, country]);

  // Respect restored camera coordinates before selecting an edition's opening region.
  // Reframing is driven by geography/company selection; changing a legend layer keeps the current view.
  const region = q.region || (edition === 'company' ? 'us' : 'asia');
  useEffect(() => {
    if (!router.isReady) return;
    const coords = typeof q.camera === 'string' ? q.camera.split(',').map(Number) : [];
    if (coords.length === 3 && coords.every(Number.isFinite) && Math.abs(coords[0]) <= 85 && Math.abs(coords[1]) <= 180 && coords[2] >= 2 && coords[2] <= 19) {
      setFlyToTarget({lat:coords[0],lng:coords[1],zoom:coords[2],immediate:true});
      return;
    }
    if (q.region && VIEWS.some(v => v.key === region)) {
      setFlyToTarget({...VIEWS.find(v => v.key === region).target,immediate:true});
      return;
    }
    if (country || companySet.size) {
      const bounds = [...(showFacilities ? visibleFacilities.map(f => [f.lat,f.lng]) : []),
        ...(showEvents ? visibleEventPoints.map(p => [p.lat,p.lng]) : [])];
      if (bounds.length) { setFlyToTarget({bounds,maxZoom:COMPANY_FIT_MAX_ZOOM,immediate:true}); return; }
    }
    const preset = VIEWS.find(v => v.key === region) || VIEWS[0];
    setFlyToTarget({...preset.target, immediate:true});
  }, [router.isReady, companiesParam, country, region, q.region, edition]);
  // Keep camera movement shareable without feeding every Leaflet moveend back into flyTo.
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
    patch({ region:view.key, camera:'' });
    setFlyToTarget({ ...view.target, nonce:Date.now() });
  };
  const visibleViolationCount = useMemo(
    () => visibleFacilities.reduce((sum, f) => sum + f.violationCount, 0),
    [visibleFacilities]
  );

  const hotspots = useMemo(
    () => visibleFacilities.filter((f) => f.violationCount > 0).slice(0, 10),
    [visibleFacilities]
  );

  // 帶 nonce 才能在重複點選同一個廠區時再次觸發 flyTo
  const focusFacility = (facility) => {
    setShowFacilities(true);
    flyTo({ lat: facility.lat, lng: facility.lng });
  };

  // 一個事件有多個地點（例：2009 EPA/DOJ 和解在 Point Comfort 與 Baton Rouge）時框住全部地點
  const focusEvent = (event) => {
    setShowEvents(true);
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
        <header className={styles.top}><h1>污染地圖</h1>
          <Link className={styles.link} href={previous?.path.startsWith('/places') ? previous.href : '/places'}>{previous?.path.startsWith('/places') ? '返回地點清單' : '以地點清單瀏覽'} →</Link>
        </header>
        <p className={styles.summary}>藍色定位針標示各地的環境事件，圓點標示美國 EPA 廠區及其違規筆數。</p>
        <div className={styles.bar}>
          <MapControls showFacilities={showFacilities} setShowFacilities={setShowFacilities} showEvents={showEvents} setShowEvents={setShowEvents} onView={changeView} />
          <label className={styles.field}>地點
            <FilterSelect value={country} onChange={e => patch({country:e.target.value,region:'',camera:'',from:''})}>
              <option value="">所有國家或地區</option>{countries.map(c => <option key={c}>{c}</option>)}
            </FilterSelect>
          </label>
        </div>
        {!showFacilities && !showEvents && <p className={styles.note} role="status">目前已隱藏地圖標記。勾選圖層即可查看位置。</p>}
        <details className={styles.disclosure}>
          <summary>篩選公司與美國廠區{companyCodes.length > 0 && ' · ' + companyCodes.length + ' 家企業'}{stateFilter !== 'all' && ' · '+stateFilter}{scope === 'violations' && ' · 僅有違規'}</summary>
          <div className={styles.filters}>
            <div className={styles.field}>公司 <CompanyMultiSelect options={companyOptions} value={companyCodes} onChange={codes => patch({companies:codes.join(','),region:'',camera:''})} /></div>
            <label className={styles.field}>EPA 廠區<FilterSelect value={scope} disabled={!showFacilities} onChange={e => patch({scope:e.target.value==='all'?'':e.target.value})}>
              <option value="all">全部廠區</option><option value="violations">僅有違規</option></FilterSelect></label>
            <label className={styles.field}>州別<FilterSelect value={stateFilter} disabled={!showFacilities} onChange={e => patch({state:e.target.value==='all'?'':e.target.value})}>
              <option value="all">全部州別（{stateOptions.length}）</option>{stateOptions.map(([state,count]) => <option value={state} key={state}>{state}（{count} 座）</option>)}</FilterSelect></label>
          </div>
          <p className={styles.summary} role="status">{eventList.length} 起事件 · {visibleFacilities.length} 座 EPA 廠區 · {visibleViolationCount.toLocaleString()} 筆 EPA 違規</p>
        </details>
        <div className={styles.sheet}>
          <div>
            <Box
              ref={mapRef}
              position={theater ? 'fixed' : 'relative'}
              inset={theater ? 0 : undefined}
              zIndex={theater ? 1400 : undefined}
              bg="white"
              h={theater ? '100dvh' : { base: 'clamp(290px, 52svh, 460px)', lg: 'clamp(420px, 65svh, 670px)' }}
              borderRadius={theater ? 0 : '4px'}
              overflow="hidden"
              borderWidth={theater ? 0 : '1px'}
              borderColor="gray.200"
              shadow="sm"
              role={theater ? 'dialog' : undefined}
              aria-modal={theater || undefined}
              aria-label={theater ? '污染地圖（劇院模式）' : undefined}
            >
              {/* 地圖右上角：一般模式只有「劇院模式」按鈕；劇院模式是圖層、視角與離開的浮動工具列 */}
              {theater ? (
                <Box position="absolute" top={3} right={3} left={{ base: 14, md: 'auto' }} zIndex={1000}
                  bg="whiteAlpha.900" borderRadius="md" shadow="md" px={3} py={2}>
                  <Wrap spacing={3} align="center" justify="flex-end">
                    <WrapItem>
                      <MapControls showFacilities={showFacilities} setShowFacilities={setShowFacilities}
                        showEvents={showEvents} setShowEvents={setShowEvents}
                        onView={changeView} size="xs" />
                    </WrapItem>
                    <WrapItem>
                      <HStack spacing={2}>
                        {canFullscreen && (
                          <Button size="xs" variant="outline" bg="white" leftIcon={<Icon as={fullscreen ? FaCompress : FaExpand} />}
                            onClick={toggleFullscreen}>
                            {fullscreen ? '結束全螢幕' : '全螢幕'}
                          </Button>
                        )}
                        <Button ref={closeButton} size="xs" colorScheme="green" leftIcon={<Icon as={FaTimes} />} onClick={exitTheater}>
                          離開（Esc）
                        </Button>
                      </HStack>
                    </WrapItem>
                  </Wrap>
                </Box>
              ) : (
                <Button ref={theaterButton} position="absolute" top={3} right={3} zIndex={1000} size="sm" bg="white" shadow="md"
                  variant="outline" leftIcon={<Icon as={FaExpand} />} onClick={() => setTheater(true)}>
                  劇院模式
                </Button>
              )}
              <PollutionMap
                facilities={visibleFacilities}
                eventPoints={visibleEventPoints}
                showFacilities={showFacilities}
                showEvents={showEvents}
                flyToTarget={flyToTarget}
                onViewport={setViewport}
                origin={origin}
              />
            </Box>

            <details className={styles.details}>
              <summary>圖例、定位精度與資料來源</summary>
              <EventLegend /><Legend />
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
          <section className={styles.rail} aria-label="地圖紀錄">
            <h2>地圖紀錄</h2>
            <Tabs size="sm" variant="line" colorScheme="green" isLazy index={tab === 'facilities' ? 1 : 0} onChange={i => patch({list:i ? 'facilities':'events'})}>
              <TabList><IndexedTab index={0}>環境事件（{eventList.length}）</IndexedTab><IndexedTab index={1}>EPA 違規熱點</IndexedTab></TabList>
              <TabPanels>
                <TabPanel p={0}>
                  {!eventList.length && <p className={styles.meta}>目前篩選範圍內沒有已收錄的事件。</p>}
                  <Box as="ul" maxH={{base:'28rem',lg:'60svh'}} overflowY="auto">
                    {eventList.map(e => <li key={e.id}>
                      <span className={styles.meta}>{e.period}</span>
                      <Link className={styles.railTitle} href={withOrigin('/events/'+e.id, origin)}>{e.title}</Link>
                      <p className={styles.meta}>{e.companies.map(c => c.short).join('、')} · {e.locations.map(l => l.plantSite).join('、')}</p>
                      <button className={styles.locate} onClick={() => focusEvent(e)}>地圖定位</button>
                    </li>)}
                  </Box>
                </TabPanel>
                <TabPanel p={0}>
                  {!hotspots.length && <p className={styles.meta}>目前篩選範圍內沒有已收錄違規的 EPA 廠區。</p>}
                  <Box as="ul" maxH={{base:'28rem',lg:'60svh'}} overflowY="auto">
                    {hotspots.map(f => <li key={f.companyId+'-'+f.facilityId}>
                      <span className={styles.meta}>{f.state} · {f.violationCount.toLocaleString()} 筆 EPA 違規</span>
                      <Link className={styles.railTitle} href={withOrigin('/companies/'+f.companyId+'/facilities/'+f.facilityId, origin)}>{f.name}</Link>
                      <p className={styles.meta}>{f.companyName}</p>
                      <button className={styles.locate} onClick={() => focusFacility(f)}>地圖定位</button>
                    </li>)}
                  </Box>
                </TabPanel>
              </TabPanels>
            </Tabs>
          </section>
        </div>
      </div>
    </Layout>
  );
}

export async function getStaticProps() {
  const { facilities, summary } = getMapData();
  const { points: eventPoints, summary: eventSummary } = getMapEvents();

  return {
    props: { facilities, summary, eventPoints, eventSummary },
  };
}
