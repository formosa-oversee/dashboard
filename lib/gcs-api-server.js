import fs from 'fs';
import path from 'path';
import { getCoordinateAccuracy } from './coordinate-precision';
import { eventPeriod, PRECISION_ORDER } from './news-labels';

/**
 * GCS Data API - Server Side Only (for getStaticProps)
 * 只能在 Next.js 的 getStaticProps/getStaticPaths 中使用
 */

let cachedData = null;

/**
 * 載入 GCS 處理後的 EPA 資料
 */
const loadGCSData = () => {
  if (cachedData) {
    return cachedData;
  }

  try {
    const dataPath = path.join(process.cwd(), 'data', 'epa-data.json');
    const rawData = fs.readFileSync(dataPath, 'utf8');
    cachedData = JSON.parse(rawData);
    return cachedData;
  } catch (error) {
    console.error('Error loading GCS data:', error.message);
    return [];
  }
};

/**
 * 獲取所有公司列表
 */
export const getAllCompanies = () => {
  const data = loadGCSData();
  return data.map(company => ({
    id: company.id,
    name: company.name,
    englishName: company.englishName || '',
    companyCode: company.companyCode,
    industry: company.industry || 'N/A',
    logoUrl: company.logoUrl || null,
    violationCount: company.violations?.length || 0,
    facilityCount: company.facilities?.length || 0,
    newsCount: company.news?.length || 0,
    enforcementCount: company.enforcementSummary?.count || 0,
    penaltyTotalUSD: company.enforcementSummary?.penaltyTotalUSD || 0,
    // 只有污染事件或罰款紀錄、不在 EPA 資料裡的公司（scripts/build-company-info.py）
    inEpaData: company.inEpaData !== false
  }));
};

/**
 * 根據公司 ID 或公司代號獲取公司完整資料
 */
export const getCompanyData = (identifier) => {
  const data = loadGCSData();

  let company = data.find(c => c.id === identifier);
  if (!company) {
    company = data.find(c => c.companyCode === identifier);
  }
  if (!company) {
    company = data.find(c => c.id === `tw-${identifier}`);
  }

  return company;
};

/**
 * 獲取公司的所有設施資訊
 */
export const getCompanyFacilities = (identifier) => {
  const company = getCompanyData(identifier);

  if (!company || !company.facilities) {
    return [];
  }

  return company.facilities;
};

/**
 * 獲取所有公司 ID（用於 getStaticPaths）
 */
export const getAllCompanyIds = () => {
  const data = loadGCSData();
  return data.map(company => company.id);
};

/**
 * EPA 的違規日期是 MM/DD/YYYY，格式不合的一律當成沒有日期
 */
const parseViolationDate = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  const matched = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!matched) return null;
  const ts = Date.UTC(Number(matched[3]), Number(matched[1]) - 1, Number(matched[2]));
  return Number.isFinite(ts) ? ts : null;
};

/**
 * 地圖資料：把所有公司的廠區攤平成帶座標的點，並聚合各廠區的違規統計
 *
 * 違規歸屬邏輯與廠區詳情頁一致（violation.facilityId === facility.facilityId），
 * 而不是掛在公司層級整包算，否則同公司的乾淨廠區會被鄰廠的違規染色。
 */
export const getMapData = () => {
  const data = loadGCSData();

  const facilities = [];
  const unmappedFacilities = [];
  const states = new Set();
  let facilityTotal = 0;
  let violationTotal = 0;
  let mappedViolationCount = 0;
  // 座標精度粗到需要標註的廠區數（小數位數少、誤差 100 公尺以上）
  let coarseCoordinateCount = 0;

  data.forEach(company => {
    const violations = company.violations || [];
    violationTotal += violations.length;

    // 先依 facilityId 聚合：筆數、最新一筆日期、最常見類型
    const aggByFacility = {};
    violations.forEach(violation => {
      const id = violation.facilityId;
      if (!id) return;

      if (!aggByFacility[id]) {
        aggByFacility[id] = { count: 0, latest: null, types: {} };
      }
      const agg = aggByFacility[id];
      agg.count += 1;

      const type = violation.violationTypeDesc || violation.violationType || '未分類';
      agg.types[type] = (agg.types[type] || 0) + 1;

      const ts = parseViolationDate(violation.date);
      if (ts && (!agg.latest || ts > agg.latest)) {
        agg.latest = ts;
      }
    });

    (company.facilities || []).forEach(facility => {
      facilityTotal += 1;

      const lat = parseFloat(facility.coordinates?.latitude);
      const lng = parseFloat(facility.coordinates?.longitude);

      // 座標缺漏或恰好是 (0,0) 的廠區不放上地圖，否則會在幾內亞灣冒出一堆假點
      const agg = aggByFacility[facility.facilityId] || { count: 0, latest: null, types: {} };
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
        unmappedFacilities.push({facilityId:facility.facilityId, name:facility.name || facility.facilityId,
          companyId:company.id, companyName:company.name, companyCode:company.companyCode || '',
          city:facility.city || '', state:facility.state || '', violationCount:agg.count, lat:null, lng:null});
        return;
      }
      mappedViolationCount += agg.count;
      if (facility.state) states.add(facility.state);
      if (getCoordinateAccuracy(lat, lng).showCircle) coarseCoordinateCount += 1;

      const topType = Object.entries(agg.types).sort((a, b) => b[1] - a[1])[0];

      facilities.push({
        facilityId: facility.facilityId,
        name: facility.name || '未命名廠區',
        companyId: company.id,
        companyName: company.name,
        companyCode: company.companyCode || '',
        industry: company.industry || 'N/A',
        city: facility.city || '',
        state: facility.state || '',
        address: facility.address || '',
        lat,
        lng,
        violationCount: agg.count,
        latestViolationDate: agg.latest ? new Date(agg.latest).toISOString().slice(0, 10) : null,
        topViolationType: topType ? topType[0] : null,
        programs: facility.programs || {}
      });
    });
  });

  // 由多到少排序：一來熱點清單直接可用，二來地圖上大圓點先畫（在下層），
  // 小圓點後畫（在上層）才不會被蓋住點不到
  facilities.sort((a, b) => b.violationCount - a.violationCount);

  return {
    facilities,
    unmappedFacilities,
    summary: {
      // 只有污染事件、沒有 EPA 設施的公司不算進地圖的公司數
      companyCount: data.filter(company => (company.facilities || []).length > 0).length,
      facilityTotal,
      mappedCount: facilities.length,
      unmappedCount: facilityTotal - facilities.length,
      violationTotal,
      mappedViolationCount,
      withViolationCount: facilities.filter(f => f.violationCount > 0).length,
      stateCount: states.size,
      coarseCoordinateCount
    }
  };
};

// 事件地點與 EPA 廠區的距離門檻：美國事件的座標取自廠區，同一廠區的不同登記也在幾公里內
const ECHO_NEARBY_KM = 3;

const distanceKm = (a, b) => {
  const dLat = (a.lat - b.lat) * 111;
  const dLng = (a.lng - b.lng) * 111 * Math.cos((b.lat * Math.PI) / 180);
  return Math.sqrt(dLat * dLat + dLng * dLng);
};

/**
 * 污染事件圖層（data/news.json，規格見 docs/pollution-news-spec.md）。
 *
 * 讀 news.json 而不是 epa-data.json：後者把同一事件複製到每家掛到的公司，地圖上會疊出重複的點。
 * 一個事件可能有多個地點，每個地點各畫一點；同一座標的事件併成一個標記，點開列出全部。
 * 美國事件的座標取自 EPA 廠區，會跟 EPA 圖層重疊，所以順便帶出同址的 EPA 廠區連結。
 */
export const getMapEvents = () => {
  let events = [];
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), 'data', 'news.json'), 'utf8');
    events = JSON.parse(raw).events || [];
  } catch (error) {
    console.error('Error loading news.json:', error);
  }

  const facilityIndex = new Map();
  loadGCSData().forEach(company => {
    (company.facilities || []).forEach(facility => {
      facilityIndex.set(facility.facilityId, {
        companyId: company.id,
        facilityId: facility.facilityId,
        name: facility.name || '未命名廠區',
        lat: parseFloat(facility.coordinates?.latitude),
        lng: parseFloat(facility.coordinates?.longitude)
      });
    });
  });

  const groups = new Map();
  const mappedEvents = new Set();
  const companies = new Set();
  const countries = new Set();
  let locationTotal = 0;
  let mappedLocationCount = 0;

  events.forEach(event => {
    const shown = (event.attribution || [])
      .filter(a => a.shown)
      .filter((a, i, all) => all.findIndex(b => b.companyCode === a.companyCode) === i)
      .map(a => ({ code: a.companyCode, short: a.companyShort || a.companyName || a.companyCode }));

    (event.locations || []).forEach(location => {
      locationTotal += 1;
      const lat = parseFloat(location.coordinates?.lat);
      const lng = parseFloat(location.coordinates?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return;

      mappedLocationCount += 1;
      mappedEvents.add(event.id);
      shown.forEach(c => companies.add(c.code));
      if (location.country) countries.add(location.country);

      const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
      // 同一座標有多個事件時，標記樣式取最粗的精度，免得把城鎮級的點畫成廠址
      if (!groups.has(key)) groups.set(key, { key, lat, lng, precision: 'facility', items: [], echoFacilities: [] });
      const group = groups.get(key);
      const precision = PRECISION_ORDER.includes(location.coordinates.precision) ? location.coordinates.precision : 'region';
      if (PRECISION_ORDER.indexOf(precision) > PRECISION_ORDER.indexOf(group.precision)) group.precision = precision;

      group.items.push({
        eventId: event.id,
        title: event.title,
        type: event.type,
        status: event.status,
        dateStart: event.dateStart,
        period: eventPeriod(event),
        plantSite: location.plantSite,
        country: location.country || '',
        precision,
        companies: shown
      });

      // 一個事件有多個地點時（例：2009 和解同時涵蓋 Point Comfort 與 Baton Rouge），只列這個地點附近的 EPA 廠區；
      // 同一工廠在 FRS 常有幾筆同名登記，同名只列一次
      (event.related?.echoFacilityIds || []).forEach(id => {
        const facility = facilityIndex.get(id);
        if (!facility || !(distanceKm(facility, { lat, lng }) <= ECHO_NEARBY_KM)) return;
        if (group.echoFacilities.some(f => f.facilityId === id || (f.companyId === facility.companyId && f.name === facility.name))) return;
        group.echoFacilities.push({ companyId: facility.companyId, facilityId: facility.facilityId, name: facility.name });
      });
    });
  });

  const points = [...groups.values()];
  points.forEach(group => group.items.sort((a, b) => String(b.dateStart).localeCompare(String(a.dateStart))));

  return {
    points,
    summary: {
      eventCount: mappedEvents.size,
      eventTotal: events.length,
      locationTotal,
      mappedLocationCount,
      pointCount: points.length,
      companyCount: companies.size,
      countryCount: countries.size
    }
  };
};

/**
 * 全站統計（首頁、關於我們）。數字都在 build 時從資料檔算，不手寫。
 */
export const getSiteStats = () => {
  const companies = loadGCSData();
  const epaCompanies = companies.filter(c => c.inEpaData !== false);
  const { summary: events } = getMapEvents();

  let enforcement = { shown: 0, jurisdictions: 0 };
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'enforcement.json'), 'utf8'));
    const shown = (raw.records || []).filter(r => r.shown);
    enforcement = { shown: shown.length, jurisdictions: new Set(shown.map(r => r.jurisdiction).filter(Boolean)).size };
  } catch (error) {
    console.error('Error loading enforcement.json:', error.message);
  }

  return {
    companyCount: companies.length,
    epaFacilityCount: epaCompanies.reduce((n, c) => n + (c.facilities?.length || 0), 0),
    epaViolationCount: epaCompanies.reduce((n, c) => n + (c.violations?.length || 0), 0),
    eventCount: events.eventTotal,
    eventCountryCount: events.countryCount,
    enforcementCount: enforcement.shown,
    enforcementJurisdictionCount: enforcement.jurisdictions,
  };
};

export default {
  getAllCompanies,
  getCompanyData,
  getCompanyFacilities,
  getAllCompanyIds,
  getMapData,
  getMapEvents,
  getSiteStats
};

// Keep the searchable directory small; a company's evidence loads on its own page.
export function getCompanyDirectory() {
  return getAllCompanies().map(summary => {
    const company = getCompanyData(summary.id);
    const ownNames = (company.news || []).flatMap(event =>
      (event.attribution || [])
        .filter(owner => owner.shown && owner.companyCode === company.companyCode)
        .map(owner => owner.companyShort)
    );
    const aliases = [...new Set([company.shortName, ...ownNames].filter(Boolean))];
    const facilityTerms = (company.facilities || []).flatMap(f => [f.name, f.city, f.state, f.country]);
    return { ...summary, aliases, facilityTerms: [...new Set(facilityTerms.filter(Boolean))] };
  });
}
