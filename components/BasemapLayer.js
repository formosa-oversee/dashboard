import { useEffect, useState } from 'react';
import { GeoJSON, Pane, TileLayer } from 'react-leaflet';
import { BASEMAP_ATTRIBUTION, BASEMAP_URL } from '../lib/basemap';
import styles from '../styles/Atlas.module.css';

export default function BasemapLayer() {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [outline, setOutline] = useState(null);
  useEffect(() => {
    if (!failed || outline) return;
    let active = true;
    // Public-domain Natural Earth 1:110m boundaries, coordinates rounded to 0.001°.
    // https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_admin_0_countries.geojson
    import('./world-outline.json').then(module => { if (active) setOutline(module.default); });
    return () => { active = false; };
  }, [failed, outline]);
  return <>
    {outline && <Pane name="basemap-outline" style={{zIndex:180,pointerEvents:'none'}}>
      <GeoJSON data={outline} interactive={false} style={{color:'#a6b6a6',weight:0.8,fillColor:'#f7f5e9',fillOpacity:1}} />
    </Pane>}
    <TileLayer key={attempt} url={BASEMAP_URL} attribution={BASEMAP_ATTRIBUTION}
      eventHandlers={{ tileerror() { setFailed(true); } }} />
    {failed && <div className={styles.mapNotice} role="status">
      <span>部分街道底圖載入失敗</span>
      <button type="button" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>重試</button>
    </div>}
  </>;
}
