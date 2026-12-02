import { currentLocale, translate } from './language';

export function containsTerm(value, term) {
  if (!value) return false;
  const source=String(value);
  return source.toLowerCase().includes(term) || (currentLocale()!=='zh-Hant' && translate(source).toLowerCase().includes(term));
}
function fieldsMatch(fields,term) {
  if (!term) return true;
  return fields.join(' ').toLowerCase().includes(term) ||
    (currentLocale()!=='zh-Hant' && fields.map(translate).join(' ').toLowerCase().includes(term));
}
export function facilityMatches(facility,term) {
  return fieldsMatch([facility.city,facility.state,facility.facilityId ?? facility.id,facility.name,facility.companyName,facility.companyId],term);
}
export function eventMatches(title,sites,companies,term) {
  return fieldsMatch([title,...sites,...companies.flatMap(c=>[c.name || c.short,c.code])],term);
}
