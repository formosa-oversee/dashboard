export function matches(site,selection) {
  if (!selection) return false;
  if (selection === 'p:'+site.key) return true;
  return site.points.some(p=>p.items.some(i=>'e:'+i.eventId===selection)) ||
    site.facilities.some(f=>'f:'+f.companyId+'/'+f.facilityId===selection);
}
export function mapSites(facilities,points) {
  const places = new globalThis.Map();
  function at(lat,lng) {
    const key = lat.toFixed(5)+','+lng.toFixed(5);
    if (!places.has(key)) places.set(key,{key,lat,lng,facilities:[],points:[]});
    return places.get(key);
  }
  facilities.forEach(f=>at(f.lat,f.lng).facilities.push(f));
  points.forEach(p=>at(p.lat,p.lng).points.push(p));
  return [...places.values()];
}
