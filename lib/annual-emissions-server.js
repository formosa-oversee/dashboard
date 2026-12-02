import releases from '../data/annual-emissions.json';
import { getAllCompanyIds, getCompanyData } from './gcs-api-server';

export function getAnnualEmissions(facility) {
  return releases.sites[facility.echo?.registryId || facility.registryId] || null;
}

export function getAnnualDirectory() {
  const facilities = [];
  const seen = new Set();
  for (const id of getAllCompanyIds()) {
    const company = getCompanyData(id);
    for (const facility of company.facilities || []) {
      const registryId = facility.echo?.registryId || facility.registryId;
      const annual = getAnnualEmissions(facility);
      if (!annual || seen.has(registryId)) continue;
      seen.add(registryId);
      const years = Object.keys(annual).map(Number);
      facilities.push({
        registryId, name: facility.name, city: facility.city, state: facility.state,
        company: company.name, companyCode: company.companyCode,
        href: '/companies/' + id + '/facilities/' + facility.facilityId,
        first: Math.min(...years), last: Math.max(...years),
        tri: Object.values(annual).reduce((n, y) => n + (y.tri?.length || 0), 0),
        ghg: Object.values(annual).filter(y => y.ghg).length,
      });
    }
  }
  if (seen.size !== Object.keys(releases.sites).length) throw new Error('An EPA reporting site has no public facility page');
  return facilities.sort((a, b) => a.companyCode.localeCompare(b.companyCode) || a.name.localeCompare(b.name));
}

export const annualSources = {
  tri: releases.triSource, triFile: releases.triFile, ghg: releases.ghgSource, ghgFile: releases.ghgFile,
};
