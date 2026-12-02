import fs from 'fs';
import path from 'path';
import { getAllCompanyIds, getCompanyData } from './gcs-api-server';
import { eventPeriod } from './news-labels';

const countryCodes = {
  美國: 'us', 中國大陸: 'cn', 越南: 'vn', 日本: 'jp', 印尼: 'id', 南韓: 'kr',
  印度: 'in', 法國: 'fr', 義大利: 'it', 瑞典: 'se', 馬來西亞: 'my', 柬埔寨: 'kh',
};

const countrySlug = name => countryCodes[name] || name;

export function getPlaces() {
  const countries = new Map();
  function getCountry(name) {
    if (!countries.has(name)) {
      countries.set(name, { name, slug: countrySlug(name), events: [], facilities: [] });
    }
    return countries.get(name);
  }

  const { events } = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/news.json'), 'utf8'));
  for (const event of events) {
    const companies = event.attribution.filter(a => a.shown)
      .filter((a, i, all) => all.findIndex(b => b.companyCode === a.companyCode) === i)
      .map(a => ({ code: a.companyCode, name: a.companyShort || a.companyName }));
    for (const name of new Set(event.locations.map(l => l.country).filter(Boolean))) {
      getCountry(name).events.push({
        id: event.id, title: event.title, period: eventPeriod(event), status: event.status,
        date: event.dateStart, companies,
        sites: [...new Set(event.locations.filter(l => l.country === name).map(l => l.plantSite))],
        source: event.sources.find(s => s.url)?.url || null,
      });
    }
  }

  for (const companyId of getAllCompanyIds()) {
    const company = getCompanyData(companyId);
    const countById = new Map();
    for (const record of company.violations || []) {
      countById.set(record.facilityId, (countById.get(record.facilityId) || 0) + 1);
    }
    for (const f of company.facilities || []) {
      getCountry('美國').facilities.push({
        id: f.facilityId, name: f.name || f.facilityId, city: f.city || '', state: f.state || '',
        companyId, companyName: company.name, count: countById.get(f.facilityId) || 0,
      });
    }
  }

  for (const country of countries.values()) {
    country.events.sort((a, b) => b.date.localeCompare(a.date));
    country.facilities.sort((a, b) => a.state.localeCompare(b.state) || a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
  }
  return [...countries.values()].sort((a, b) => b.events.length - a.events.length || a.name.localeCompare(b.name, 'zh-Hant'));
}
