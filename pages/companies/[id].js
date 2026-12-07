import FilterSelect from '../../components/FilterSelect';
import controls from '../../styles/Controls.module.css';
import IndexedTab from '../../components/IndexedTab';
import { useEffect, useMemo, useState } from 'react';
import SearchMetadata from '../../components/SearchMetadata';
import { useEdition } from '../../lib/edition';
import { packEpaRecords, unpackEpaRecords, companyWebsite } from '../../lib/record-data';
import styles from '../../styles/Records.module.css';
import {
  Box, Container, Heading, Text, Tabs, TabList, TabPanels, TabPanel,
  Table, Thead, Tbody, Tr, Th, Td, Badge, HStack, VStack, Link as ChakraLink,
  SimpleGrid, Card, CardBody, Divider, Icon,
  Alert, AlertIcon, AlertTitle, AlertDescription,
} from '@chakra-ui/react';
import { FaExternalLinkAlt, FaNewspaper, FaBuilding } from 'react-icons/fa';
import { getCompanyData, getAllCompanyIds } from '../../lib/gcs-api-server';
import { OFFENSE_CATEGORIES, offenseInfo, authorityLabel, formatUSD } from '../../lib/enforcement';
import { ECHO_PROGRAMS, ECHO_PROGRAMS_NOTE } from '../../lib/echo-programs';
import Layout from '../../components/Layout';
import { CompanyReports, EventReportLinks } from '../../components/report/CompanyReports';
import Link from 'next/link';
import { useRouter } from 'next/router';
import EpaRecordList, { epaRecord } from '../../components/EpaRecordList';
import EnforcementSource from '../../components/EnforcementSource';
import { recordOrigin, nextRecord, withOrigin } from '../../lib/record-navigation';
import { EVENT_TYPES, EVENT_STATUSES, eventPeriod } from '../../lib/news-labels';

const NEWS_SPEC_URL = 'https://github.com/formosa-oversee/dashboard/blob/main/docs/pollution-news-spec.md';

function FacilityRow({ facility, companyId, currentPath, recordCount, origin }) {
  const programs = Object.entries({ air: '空氣', water: '水', waste: '廢棄物', toxics: '有毒物質' })
    .filter(([key]) => facility.programs?.[key]).map(([,label]) => label);
  const target = nextRecord('/companies/' + companyId + '/facilities/' + facility.facilityId, currentPath + '#facilities', origin);
  return <li className={styles.row}>
    <p className={styles.meta}>{[facility.city, facility.state, facility.country].filter(Boolean).join(', ')}</p>
    <h3 className={styles.itemTitle}><Link href={target}>{facility.name} →</Link></h3>
    <p>本站收錄 {recordCount.toLocaleString()} 筆 EPA 紀錄</p>
    <p className={styles.fine}>設施 ID {facility.facilityId}{facility.shareholding && ' · 持股 ' + facility.shareholding}{programs.length > 0 && ' · ' + programs.join('／')}</p>
  </li>;
}

function EventCard({ event, companyData, events, origin, currentPath }) {
  const current = currentPath + '#' + event.id;
  const detail = nextRecord('/events/' + event.id, current, origin);
  const status = EVENT_STATUSES[event.status];
  const facilities = (companyData.facilities || []).filter(f => event.related?.echoFacilityIds?.includes(f.facilityId));
  const related = events.filter(e => event.related?.eventIds?.includes(e.id));
  const others = (event.attribution || []).filter(a => a.shown && a.companyCode !== companyData.companyCode)
    .filter((a,i,all) => all.findIndex(b => b.companyCode === a.companyCode) === i);
  return <article id={event.id} className={styles.row}>
    <p className={styles.meta}><span>{eventPeriod(event)}</span><span>{(event.locations || []).map(l => l.plantSite).join('、')}</span></p>
    <h3 className={styles.itemTitle}><Link href={detail}>{event.title}</Link></h3>
    <p className={styles.meta}><span>{EVENT_TYPES[event.type]?.label || event.type}</span><Badge variant="outline" colorScheme={status?.color}>{status?.label || event.status}</Badge></p>
    <Link href={detail} className={styles.back}>查看事件與來源 →</Link>
    <EventReportLinks eventId={event.id} />
    <details>
      <summary>事件摘要與歸屬資料</summary><p>{event.summary}</p>
      {(event.holdings || []).map((h,i) => {
        const group = event.groupControl?.find(g => g.group === h.group);
        return <div key={i}><p>{h.entity} · {h.companyShort || companyData.name}{h.effectivePct != null && ' 有效持股 ' + h.effectivePct + '%'}
          {h.reason === 'group' && group && '（' + group.group + '合計 ' + group.totalPct + '%）'}</p>
          {h.path?.length > 0 && <p className={styles.fine}>{h.path.join(' → ')}</p>}
          {h.basis && <p className={styles.fine}>{h.basis}</p>}
        </div>;
      })}
      <p className={styles.fine}>有效持股依收錄財報中該公司的持股鏈計算，事件當時的比例可能不同。</p>
      {others.map(a => <p key={a.companyCode}><Link className={styles.action} href={nextRecord('/companies/tw-' + a.companyCode, current, origin, event.id)}>{a.companyShort || a.companyName}（{a.effectivePct}%）</Link></p>)}
      {facilities.map(f => <p key={f.facilityId}><Link className={styles.action} href={nextRecord('/companies/' + companyData.id + '/facilities/' + f.facilityId, current, origin)}>相關廠區 · {f.name}</Link></p>)}
      {related.map(e => <p key={e.id}><Link className={styles.action} href={nextRecord('/events/' + e.id, current, origin)}>相關事件 · {e.title}</Link></p>)}
      <p><Link href={nextRecord('/events/' + event.id,current, origin,'sources')} className={styles.action}>查閱原始來源與封存（{event.sourceCount}）</Link></p>
    </details>
  </article>;
}

// 罰款紀錄（Violation Tracker，data/enforcement.json）
const holdingText = (h) => {
  if (!h) return null;
  const parts = [];
  if (h.path?.length > 1) parts.push(h.path.join(' → '));
  else if (h.effectivePct != null && h.effectivePct < 100) parts.push(`${h.path?.[0] || ''} 有效持股 ${h.effectivePct}%`);
  if (h.method === 'curated-associate') parts.push('關聯企業');
  if (h.method === 'curated-group-affiliate') parts.push('集團合資，與其他台灣上市公司共同持有');
  if (h.confidence === 'medium') parts.push('歸屬信心中等');
  return parts.join('，') || null;
};

const EnforcementPanel = ({ records, category, setCategory }) => {
  if (records.length === 0) return <Text>本站目前未收錄這家公司的境外罰款紀錄。</Text>;

  const rows = records.map(r => ({ ...r, offense: offenseInfo(r.offenseType) }));
  const counts = rows.reduce((m, r) => ({ ...m, [r.offense.category]: (m[r.offense.category] || 0) + 1 }), {});
  const filtered = category === 'all' ? rows : rows.filter(r => r.offense.category === category);
  const total = filtered.filter(r => !r.isDuplicateFlagged).reduce((sum, r) => sum + r.penaltyAmountUSD, 0);
  const dupCount = filtered.filter(r => r.isDuplicateFlagged).length;
  const parents = [...new Map(records.map(r => [r.parentUrl, r.parentInSource])).entries()];
  const filters = [['all', `全部（${rows.length}）`],
    ...Object.entries(OFFENSE_CATEGORIES).filter(([k]) => counts[k]).map(([k, c]) => [k, `${c.label}（${counts[k]}）`])];

  return (
    <VStack align="stretch" spacing={4}>
      <Text fontSize="sm" color="gray.600">
        美國聯邦與州政府，以及歐盟、南韓、香港等其他國家主管機關，對這家公司和依持股歸屬到它的子公司、關聯企業的執法與罰款紀錄。
        只收錄有罰款或和解金額的案件，沒有紀錄不代表沒有違規；台灣母公司取得控制以前的罰款不列入。
      </Text>
      <EnforcementSource snapshotDate={records[0].snapshotDate} />
      <Text fontSize="sm" color="gray.600">
        查看來源紀錄：
        {parents.map(([url, name], i) => (
          <span key={url}>
            {i > 0 && '、'}
            <ChakraLink href={url} isExternal color="teal.600">
              {name}{url.includes('violationtrackerglobal') && '（Global）'} <Icon as={FaExternalLinkAlt} mx="2px" boxSize={3} />
            </ChakraLink>
          </span>
        ))}
      </Text>
      <HStack spacing={2} flexWrap="wrap">
        {filters.map(([k, label]) => (
          <button type="button" className={controls.choice} key={k} aria-pressed={category === k} onClick={() => setCategory(k)}>
            {label}
          </button>
        ))}
      </HStack>
      <Text fontWeight="semibold">
        {filtered.length} 筆，罰款合計 {formatUSD(total)}
        {dupCount > 0 && <Text as="span" fontWeight="normal" fontSize="sm" color="gray.600">（來源標為與其他紀錄重複計算的 {dupCount} 筆不計入）</Text>}
      </Text>
      <Box borderWidth="1px" borderRadius="lg" overflowX="auto">
        <Table className={styles.fines} variant="simple" size="sm">
          <Thead bg="gray.100">
            <Tr>
              <Th>年份</Th>
              <Th>受罰實體</Th>
              <Th>違規類型</Th>
              <Th>機關／地區</Th>
              <Th isNumeric>罰款</Th>
              <Th>來源</Th>
            </Tr>
          </Thead>
          <Tbody>
            {filtered.map(r => (
              <Tr key={r.caseId}>
                <Td data-label="年份">{r.year}</Td>
                <Td data-label="受罰實體" minW="220px">
                  <Text>{r.companyNameInSource}{r.facilityState && <Text as="span" color="gray.500">（{r.facilityState}）</Text>}</Text>
                  {holdingText(r.holding) && <Text fontSize="xs" color="gray.500">{holdingText(r.holding)}</Text>}
                </Td>
                <Td data-label="違規類型" minW="140px">
                  <Badge colorScheme={r.offense.color} mr={1}>{r.offense.categoryLabel}</Badge>
                  <Text as="span" fontSize="sm">{r.offense.label}</Text>
                </Td>
                <Td data-label="機關／地區" minW="160px">{authorityLabel(r)}</Td>
                <Td data-label="罰款" isNumeric whiteSpace="nowrap">
                  US${r.penaltyAmountUSD.toLocaleString()}
                  {r.isDuplicateFlagged && <Text fontSize="xs" color="gray.500">重複計算</Text>}
                </Td>
                <Td data-label="來源" whiteSpace="nowrap">
                  <ChakraLink href={r.sourceUrl || r.parentUrl} isExternal color="teal.600">
                    {r.sourceUrl ? '紀錄' : '母公司頁'} <Icon as={FaExternalLinkAlt} mx="2px" boxSize={3} />
                  </ChakraLink>
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </Box>
    </VStack>
  );
};

// 優先顯示可供閱讀的污染事件，再依現有資料開啟罰款、EPA 紀錄或廠區。
const sectionKeys = ['news', 'epa', 'enforcement', 'facilities'];

const defaultTabIndex = (company, edition) => {
  if (edition === 'company' && company?.facilities?.length) return 3;
  if (edition === 'company' && company?.enforcement?.length) return 2;
  if ((company?.news?.length || 0) > 0) return 0;
  if ((company?.enforcement?.length || 0) > 0) return 2;
  if (company?.recordCount) return 1;
  return 3;
};

const CompanyDetail = ({ companyData, epa }) => {
  const violationData = useMemo(() => unpackEpaRecords(epa).map(epaRecord), [epa]);
  const router = useRouter();
  const origin = recordOrigin(router.query.from);
  const edition = useEdition();
  const [tabIndex, setTabIndex] = useState(defaultTabIndex(companyData, edition));
  const filters = new URLSearchParams();
  for (const key of ['plant','program','site','category']) {
    if (typeof router.query[key] === 'string') filters.set(key,router.query[key]);
  }
  const selectedViolationPlant = filters.get('plant') || 'all';
  const selectedProgram = filters.get('program') || 'all';
  const selectedEventSite = filters.get('site') || 'all';
  const selectedCategory = filters.get('category') || 'all';
  const companyPath = '/companies/' + (companyData?.id || '');
  const currentPath = companyPath + (filters.size ? '?' + filters.toString() : '');

  useEffect(() => {
    let frame;
    function openSection() {
      const hash = window.location.hash.slice(1);
      const section = sectionKeys.indexOf(hash);
      const event = companyData?.news?.find(item => item.id === hash);
      setTabIndex(event ? 0 : section >= 0 ? section : defaultTabIndex(companyData, edition));
      if (event) frame = requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
    }
    openSection();
    router.events.on('hashChangeComplete', openSection);
    window.addEventListener('hashchange', openSection);
    return () => {
      router.events.off('hashChangeComplete', openSection);
      window.removeEventListener('hashchange', openSection);
      cancelAnimationFrame(frame);
    };
  }, [companyData, edition, router.events]);

  function selectSection(index) {
    setTabIndex(index);
    router.replace(withOrigin(currentPath, origin?.href, sectionKeys[index]), undefined, { shallow: true, scroll: false });
  }

  function updateFilter(key, value) {
    const params = new URLSearchParams(filters);
    if (value === 'all') params.delete(key);
    else params.set(key, value);
    if (key === 'plant') params.delete('program');
    const path = companyPath + (params.size ? '?' + params.toString() : '');
    router.replace(withOrigin(path, origin?.href, sectionKeys[tabIndex]), undefined, {shallow: true, scroll: false});
  }

  if (!companyData) {
    return (
      <Layout>
        <Container maxW="container.xl" py={10}>
          <Alert status="error">
            <AlertIcon />
            <AlertTitle>無法載入公司資訊！</AlertTitle>
            <AlertDescription>請確認公司ID是否正確。</AlertDescription>
          </Alert>
        </Container>
      </Layout>
    );
  }

  const companyInfo = {
    name: companyData.name,
    englishName: companyData.englishName,
    facilityId: companyData.id,
    facilityName: companyData.facilities?.[0]?.name || '總公司',
    address: companyData.address || 'N/A',
    industry: companyData.industry || 'N/A',
    reportUrl: companyWebsite(companyData.website),
    logoUrl: companyData.logoUrl,
    foundedYear: companyData.foundedDate?.substring(0, 4) || 'N/A',
    foundedDate: companyData.foundedDate || 'N/A',
    listedDate: companyData.listedDate || 'N/A',
    companyType: companyData.companyType || 'N/A',
    companyCode: companyData.companyCode || 'N/A',
    chairman: companyData.chairman || 'N/A',
    capital: companyData.capital || 'N/A',
    totalFacilities: companyData.facilities?.length || 0,
    totalViolations: violationData.length,
    totalEnforcements: companyData.enforcement?.length || 0
  };


  // 只有污染事件、不在 EPA 資料裡的公司：EPA 欄位不顯示 0，避免被讀成「沒有違規」
  const inEpaData = companyData.inEpaData !== false;

  const facilityCounts = new Map();
  for (const record of violationData) {
    facilityCounts.set(record.facilityId, (facilityCounts.get(record.facilityId) || 0) + 1);
  }
  const facilities = [...(companyData.facilities || [])].sort((a, b) =>
    (facilityCounts.get(b.facilityId) || 0) - (facilityCounts.get(a.facilityId) || 0)
  );
  const events = companyData.news || [];
  const enforcementRecords = companyData.enforcement || [];
  const eventSites = [...new Set(events.flatMap(e => (e.locations || []).map(l => l.plantSite)))].sort();
  const eventSiteOptions = [{ value: 'all', label: '所有廠區' }, ...eventSites.map(site => ({ value: site, label: site }))];
  const filteredEvents = selectedEventSite === 'all'
    ? events
    : events.filter(e => (e.locations || []).some(l => l.plantSite === selectedEventSite));

  // Extract plant site options from violations data to ensure exact match
  const violationPlantSites = [...new Set(
    violationData
      .map(v => v.plantSite)
      .filter(site => site && site !== 'N/A')
  )];
  const plantSiteOptions = [
    { value: 'all', label: '所有廠區' },
    ...violationPlantSites.sort().map(site => ({ value: site, label: site }))
  ];

  // 廠區與類別（水污染／空污／有害廢棄物／EPA 執法案件）兩個篩選疊加；類別按鈕的筆數跟著廠區篩選
  const plantViolations = selectedViolationPlant === 'all'
    ? violationData
    : violationData.filter(v => v.plantSite === selectedViolationPlant);
  const programCounts = plantViolations.reduce((m, v) => ({ ...m, [v.program]: (m[v.program] || 0) + 1 }), {});
  const programFilters = [['all', `全部（${plantViolations.length.toLocaleString()}）`],
    ...Object.entries(ECHO_PROGRAMS).filter(([k]) => programCounts[k]).map(([k, p]) => [k, `${p.label}（${programCounts[k].toLocaleString()}）`])];
  const filteredViolations = selectedProgram === 'all' ? plantViolations : plantViolations.filter(v => v.program === selectedProgram);
  const epaPenaltyTotal = filteredViolations.reduce((sum, v) => sum + (v.penaltyUSD || 0), 0);

  const back = origin || {label:'企業名錄',href:'/companies'};
  return (
    <Layout>
      <SearchMetadata path={'/companies/' + companyData.id} company={companyData} />
      <article className={styles.page}>
        <header className={styles.mast}><div className={styles.mastInner}>
          <Link className={styles.back} href={back.href}>← {back.label}</Link>
          <p className={styles.meta}><span>股票代號 {companyInfo.companyCode}</span><span>{companyInfo.industry}</span></p>
          <h1 className={styles.title}>{companyInfo.name}</h1>
          {companyInfo.englishName && companyInfo.englishName !== 'N/A' && <p className={styles.meta} lang="en">{companyInfo.englishName}</p>}
          {edition === 'company' && <div className={styles.mastTools}>
            <a href="#registration" className={styles.action} onClick={() => { const box = document.getElementById('registration'); if (box) box.open = true; }}>公司登記與統計資料</a>
            {companyInfo.reportUrl && <a href={companyInfo.reportUrl} className={styles.action} target="_blank" rel="noreferrer">公司官網 ↗</a>}
          </div>}
        </div></header>
      <div className={styles.inner + ' ' + styles.content}>
        <h2 className={styles.sectionTitle}>海外環境紀錄</h2>
        {!inEpaData && <p className={styles.fine}>本站的美國 EPA 廠區與紀錄資料未涵蓋這家公司。</p>}
        <Tabs className={styles.companyTabs} variant="unstyled" index={tabIndex} onChange={selectSection} isLazy>
          <TabList display="grid" gridTemplateColumns={{base: 'repeat(2,minmax(0,1fr))', md: 'repeat(4,minmax(0,1fr))'}} gap={1} mb={3}>
            <IndexedTab index={0}>污染事件（{events.length}）</IndexedTab>
            <IndexedTab index={1}>EPA 紀錄（{inEpaData ? violationData.length.toLocaleString() : '—'}）</IndexedTab>
            <IndexedTab index={2}>罰款紀錄（{enforcementRecords.length}）</IndexedTab>
            <IndexedTab index={3}>美國廠區（{inEpaData ? companyInfo.totalFacilities : '—'}）</IndexedTab>
          </TabList>
          <TabPanels>

            {/* 污染事件 Tab */}
            <TabPanel>
              <VStack align="stretch" spacing={4}>
                <Text fontSize="sm" color="gray.600">
                  收錄台灣上市公司境外據點的污染事件。依官方文件、公司資料或獨立報導查證，事件狀態隨來源標示。
                  <ChakraLink href={NEWS_SPEC_URL} isExternal color="teal.600" ml={1}>收錄原則</ChakraLink>
                </Text>
                {eventSites.length > 1 && (
                  <Box maxW="md">
                    <Text as="label" htmlFor="selectedEventSite" fontWeight="semibold">篩選廠區</Text>
                    <FilterSelect fullWidth id="selectedEventSite" value={selectedEventSite} onChange={e => updateFilter('site',e.target.value)}>
                      {eventSiteOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </FilterSelect>
                  </Box>
                )}
                {filteredEvents.length > 0 ? (
                  filteredEvents.map(event => (
                    <EventCard key={event.id} event={event} companyData={companyData} events={events} origin={origin} currentPath={currentPath} />
                  ))
                ) : (
                  <Text>目前沒有收錄這家公司的境外污染事件。</Text>
                )}
              </VStack>
            </TabPanel>

            {/* 環境違規記錄 Tab */}
            <TabPanel>
              <VStack align="stretch" spacing={4}>
                {inEpaData && <Text fontSize="sm" color="gray.600">{ECHO_PROGRAMS_NOTE}</Text>}
                {plantSiteOptions.length > 1 && (
                  <Box maxW="md">
                    <Text as="label" htmlFor="selectedViolationPlant" fontWeight="semibold">篩選廠區</Text>
                    <FilterSelect fullWidth id="selectedViolationPlant" value={selectedViolationPlant} onChange={e => updateFilter('plant',e.target.value)}>
                      {plantSiteOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </FilterSelect>
                  </Box>
                )}
                {programFilters.length > 2 && (
                  <HStack spacing={2} flexWrap="wrap">
                    {programFilters.map(([k, label]) => (
                      <button type="button" className={controls.choice} key={k} aria-pressed={selectedProgram === k} onClick={() => updateFilter('program',k)}>
                        {label}
                      </button>
                    ))}
                  </HStack>
                )}
                {epaPenaltyTotal > 0 && (
                  <Text fontSize="sm" fontWeight="semibold">
                    EPA 紀錄中有罰款金額的處分合計 {formatUSD(epaPenaltyTotal)}
                    <Text as="span" fontWeight="normal" color="gray.600">（與「罰款紀錄」分頁可能是同一批案件）</Text>
                  </Text>
                )}
                {filteredViolations.length > 0 ? (
                  <EpaRecordList key={companyData.id + selectedViolationPlant + selectedProgram}
                    records={filteredViolations} origin={origin} currentPath={currentPath} companyId={companyData.id} facilities={companyData.facilities || []} />
                ) : (
                  <Text>{inEpaData ? '本站未收錄符合這組條件的 EPA 紀錄。' : '本站的美國 EPA 資料未涵蓋這家公司。'}</Text>
                )}
              </VStack>
            </TabPanel>

            {/* 罰款紀錄 Tab：換公司時重新掛載，篩選跟著重設 */}
            <TabPanel>
              <EnforcementPanel key={companyData.id} records={enforcementRecords} category={selectedCategory} setCategory={value => updateFilter('category',value)} />
            </TabPanel>
            <TabPanel>
              {/* Facilities List */}
              <VStack spacing={3} align="stretch" mb={4}>
                <h3 className={styles.sectionTitle}>美國廠區</h3>
                {inEpaData ? (
                  <ul className={styles.rows}>
                    {facilities.map(facility => (
                      <FacilityRow key={facility.facilityId} currentPath={currentPath} facility={facility} companyId={companyData.id} origin={origin} recordCount={facilityCounts.get(facility.facilityId) || 0} />
                    ))}
                  </ul>
                ) : (
                  <Alert status="info" borderRadius="md">
                    <AlertIcon />
                    <AlertDescription>
                      本站的美國 EPA 資料未涵蓋這家公司。
                      {events.length > 0 && '污染事件來自官方文件與新聞報導。'}
                      {enforcementRecords.length > 0 && '罰款紀錄來自 Violation Tracker。'}
                    </AlertDescription>
                  </Alert>
                )}
              </VStack>

            </TabPanel>
          </TabPanels>
        </Tabs>
        <Box mt={6}><CompanyReports companyCode={companyData.companyCode} /></Box>
        <Box as="details" id="registration" mt={6} borderTopWidth="1px" py={4}>
          <Box as="summary" cursor="pointer" fontWeight="bold" color="green.800">公司登記與統計資料</Box>
          {companyInfo.logoUrl && <img src={companyInfo.logoUrl} alt={companyInfo.name + '標誌'} className={styles.registrationLogo} loading="lazy" />}
        {/* Company Basic Info */}
        {companyInfo && (
          <VStack spacing={6} align="stretch" py={4}>
            <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
              <Card variant="outline" borderWidth="1px" borderColor="gray.200" borderRadius="md">
                <CardBody>
                  <VStack align="start" spacing={4}>
                    <Heading size="md" color="green.600" mb={2}><Icon as={FaBuilding} mr={2} />基本資訊</Heading>
                    <Divider />
                    {Object.entries({
                      "公司名稱": companyInfo.name,
                      "公司代號": companyInfo.companyCode,
                      "公司類型": companyInfo.companyType,
                      "董事長": companyInfo.chairman,
                      "地址": companyInfo.address,
                      "產業": companyInfo.industry,
                      "成立日期": companyInfo.foundedDate,
                      "上市日期": companyInfo.listedDate,
                      "資本額": companyInfo.capital !== 'N/A' ? `NT$ ${parseInt(companyInfo.capital).toLocaleString()}` : 'N/A',
                    }).map(([key, value]) => (
                      <HStack key={key} width="100%" align="baseline" justifyContent="space-between">
                        <Text flexShrink={0} fontWeight="semibold" color="gray.600">{key}</Text>
                        <Text color="gray.800" textAlign="right">{value || 'N/A'}</Text>
                      </HStack>
                    ))}
                  </VStack>
                </CardBody>
              </Card>

              <Card variant="outline" borderWidth="1px" borderColor="gray.200" borderRadius="md">
                <CardBody>
                  <VStack align="start" spacing={4}>
                    <Heading size="md" color="green.600" mb={2}><Icon as={FaNewspaper} mr={2} />統計資訊</Heading>
                    <Divider />
                     {Object.entries({
                      "美國 EPA 廠區數": inEpaData ? companyInfo.totalFacilities : '不在 EPA 資料範圍',
                      "美國 EPA 紀錄數": inEpaData ? companyInfo.totalViolations : '不在 EPA 資料範圍',
                      "污染事件數": events.length,
                      "罰款紀錄": enforcementRecords.length > 0
                        ? `${enforcementRecords.length} 筆（${formatUSD(companyData.enforcementSummary?.penaltyTotalUSD || 0)}）`
                        : 0,
                      ...(companyInfo.reportUrl && { "官方網站": (
                        <ChakraLink href={companyInfo.reportUrl} isExternal color="teal.500">
                          查看網站 <Icon as={FaExternalLinkAlt} mx="2px" />
                        </ChakraLink>
                      ) }),
                    }).map(([key, value]) => (
                      <HStack key={key} width="100%" align="baseline" justifyContent="space-between">
                        <Text flexShrink={0} fontWeight="semibold" color="gray.600">{key}</Text>
                        <Box textAlign="right">{typeof value === 'string' || typeof value === 'number' ? value : value || 'N/A'}</Box>
                      </HStack>
                    ))}
                  </VStack>
                </CardBody>
              </Card>
            </SimpleGrid>
            {tabIndex !== 3 && facilities.length > 0 && <section>
              <h3 className={styles.sectionTitle}>美國廠區</h3>
              <ul className={styles.companyIndex}>{facilities.map(facility =>
                <li key={facility.facilityId}><Link prefetch={false}
                  href={companyPath + '/facilities/' + facility.facilityId}>
                  <span translate="no">{facility.name} ({facility.facilityId})</span>
                </Link></li>)}</ul>
            </section>}
          </VStack>
        )}

        </Box>
      </div></article>
    </Layout>
  );
};

export default CompanyDetail;

// getStaticPaths - 生成所有公司頁面路徑
export async function getStaticPaths() {
  const companyIds = getAllCompanyIds();

  const paths = companyIds.map(id => ({
    params: { id }
  }));

  return {
    paths,
    fallback: false
  };
}

// getStaticProps - 載入特定公司資料
export async function getStaticProps({ params }) {
  const company = getCompanyData(params.id);
  if (!company) return { notFound: true };
  const { violations = [], facilities = [], news = [], enforcement = [], metadata, parentCompany, ...identity } = company;
  // Original source documents and map geometry live on the linked event and
  // facility pages. The company index only needs the visible relations.
  const companyData = {
    ...identity,
    recordCount: violations.length,
    facilities: facilities.map(({facilityId, name, city, state, country, programs, shareholding, echo}) => ({
      facilityId, name, city, state, country, programs: programs || {}, shareholding: shareholding || null,
      echo: echo?.dfrUrl ? {dfrUrl:echo.dfrUrl} : null,
    })),
    news: news.map(({id, type, status, title, summary, dateStart, dateEnd, related, locations, holdings, groupControl, attribution, sources}) => ({
      id, type, status, title, summary, dateStart, dateEnd:dateEnd || null,
      related:related || null, locations:locations.map(({plantSite}) => ({plantSite})),
      holdings:holdings || [], groupControl:groupControl || [], attribution:attribution.filter(a => a.shown).map(a => ({
        companyCode:a.companyCode, shown:true, companyShort:a.companyShort || null, companyName:a.companyName,
        effectivePct:a.effectivePct ?? null,
      })), sourceCount:sources.length,
    })),
    enforcement,
  };
  return { props: { companyData, epa: packEpaRecords(violations) } };
} 