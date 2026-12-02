// Prefer the project's keyed CARTO basemap. The public OSM raster layer covers
// ordinary interactive viewing in a local preview without a configured key.
const cartoKey = process.env.NEXT_PUBLIC_CARTO_KEY;
const osmCredit = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const BASEMAP_URL = cartoKey
  ? `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${cartoKey}`
  : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export const BASEMAP_ATTRIBUTION = cartoKey
  ? osmCredit + ' &copy; <a href="https://carto.com/attributions">CARTO</a>'
  : osmCredit;
