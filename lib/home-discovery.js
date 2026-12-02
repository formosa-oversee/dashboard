import { EVENT_TYPES, EVENT_STATUSES, eventPeriod } from './news-labels';
import { currentLocale, localizedHref, translate } from './language';

const normalize = value => String(value || '').normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu,'$1').normalize('NFC').replaceAll('臺', '台').toLowerCase().trim();
const unique = values => [...new Set(values.filter(Boolean))];
const EXACT_MATCH = 10;

export function eventSummary(event) {
  const owners = event.attribution.filter(owner => owner.shown);
  const countries = unique(event.locations.map(place => place.country));
  return {
    id: event.id,
    title: event.title,
    date: event.dateStart,
    period: eventPeriod(event),
    type: event.type,
    status: event.status,
    sourceCount: event.sources.length,
    countries,
    owners: unique(owners.map(owner => owner.companyShort || owner.companyName)),
    ownerCodes: unique(owners.map(owner => owner.companyCode)),
    places: unique(event.locations.map(place => place.plantSite)),
    keywords: unique([
      ...owners.flatMap(owner => [owner.companyName, owner.companyShort, owner.companyCode]),
      ...event.entities.map(entity => entity.name),
      EVENT_TYPES[event.type]?.label, EVENT_STATUSES[event.status]?.label, event.summary,
    ]),
  };
}

export function searchDirectory(companies, events, query) {
  const term = normalize(query);
  const words = term.split(/\s+/).filter(Boolean);
  const score = (preferred, extra) => {
    const names = preferred.map(normalize);
    const fields = [...names, ...extra.map(normalize)];
    if(currentLocale()!=='zh-Hant'){
      const localizedNames=preferred.map(value=>normalize(translate(value)));
      names.push(...localizedNames);
      fields.push(...localizedNames,...extra.map(value=>normalize(translate(value))));
    }
    if (!words.every(word => fields.some(field => field.includes(word)))) return -1;
    if (names.includes(term)) return EXACT_MATCH;
    if (words.every(word => names.some(name => name.includes(word)))) return 5;
    return 1;
  };
  const eventHits = events.map(event => ({
    kind: 'event', item: event, score: term ? score(
      [event.title, ...event.places, ...event.countries],
      Array.isArray(event.keywords) ? event.keywords : [event.keywords]) : 0,
  })).filter(hit => hit.score >= 0);
  const relatedByCode = new Map();
  if (term) {
    for (const hit of eventHits) {
      if (hit.score < 5) continue;
      for (const code of hit.item.ownerCodes) {
        if (!relatedByCode.has(code)) relatedByCode.set(code, hit.item.title);
      }
    }
  }
  const companyHits = companies.map(company => {
    const directScore = term ? score(
      [company.name, company.companyCode, company.englishName, ...company.aliases],
      [company.industry, ...company.facilityTerms]) : 0;
    const relatedEvent = relatedByCode.get(company.companyCode);
    return {
      kind: 'company', item: company,
      score: directScore < 0 && relatedEvent ? 0 : directScore,
      exactMatch: directScore === EXACT_MATCH,
      relatedEvent: directScore < 0 ? relatedEvent : null,
    };
  }).filter(hit => hit.score >= 0);
  return { company: companyHits, event: eventHits };
}

export function resultsPath({q, view, page = 1, country, type}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (view) params.set('view', view);
  if (country) params.set('country', country);
  if (type) params.set('type', type);
  if (page > 1) params.set('page', String(page));
  return localizedHref(params.size ? '/search?' + params.toString() : '/search');
}
