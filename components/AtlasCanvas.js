import { useEffect, useRef, useState } from 'react';
import Map from 'ol/Map';
import View from 'ol/View';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import CircleGeometry from 'ol/geom/Circle';
import TopoJSON from 'ol/format/TopoJSON';
import VectorLayer from 'ol/layer/Vector';
import TileLayer from 'ol/layer/Tile';
import Graticule from 'ol/layer/Graticule';
import VectorSource from 'ol/source/Vector';
import Cluster from 'ol/source/Cluster';
import XYZ from 'ol/source/XYZ';
import { fromLonLat, toLonLat, getPointResolution } from 'ol/proj';
import { boundingExtent } from 'ol/extent';
import { defaults as interactions } from 'ol/interaction/defaults';
import { ScaleLine } from 'ol/control';
import { Circle, Fill, RegularShape, Stroke, Style, Text } from 'ol/style';
import { FiMinus, FiPlus } from 'react-icons/fi';
import { BASEMAP_URL, BASEMAP_ATTRIBUTION } from '../lib/basemap';
import { getMarkerRadius, getPollutionLevel } from '../lib/pollution-scale';
import { getCoordinateAccuracy } from '../lib/coordinate-precision';
import { matches } from '../lib/atlas-sites';
import { currentLocale, translate } from '../lib/language';
import styles from '../styles/Atlas.module.css';

const ink = '#224d41', paper = '#fffdf3', sea = '#dce8e6';
const covered = {US:'美國',CN:'中國大陸',VN:'越南',JP:'日本',ID:'印尼',KR:'南韓',IN:'印度',FR:'法國',IT:'義大利',SE:'瑞典',MY:'馬來西亞',KH:'柬埔寨'};
const fill = color => new Fill({color});
const stroke = (color,width) => new Stroke({color,width});
const land = color => new Style({fill:fill(color),stroke:stroke('#a7afa0',.8)});
const cartography = {land:land('#f4f2e8'),covered:land('#e9e9d8'),lakes:land(sea),
  states:new Style({stroke:stroke('#c8c9ba',.7)}),rivers:new Style({stroke:stroke('#a7c4c5',.8)})};
const areaHint = new Style({stroke:new Stroke({color:'#426953',width:1.2,lineDash:[4,4]}),fill:fill('rgba(60,89,64,.08)')});
const labels = new globalThis.Map();
function labelStyle(name,city) {
  const key = (city ? 'city:' : 'country:') + name;
  if (!labels.has(key)) labels.set(key,new Style({text:new Text({text:name,
    font:city ? '11px system-ui,sans-serif' : '500 13px Georgia,system-ui,serif',
    fill:fill(city ? '#626c62' : '#4a5c51'),stroke:stroke('#f8f6ec',3.2),overflow:true})}));
  return labels.get(key);
}

function symbol(cluster, selected) {
  const members = cluster.get('features');
  const places = members.map(f => f.get('site'));
  const active = places.some(site => matches(site,selected));
  const events = places.flatMap(site => site.points);
  const count = places.length;
  const edge = active ? '#112f25' : '#fffdf5';
  const color = events.length ? ink : getPollutionLevel(Math.max(...places.flatMap(s=>s.facilities.map(f=>f.violationCount)))).color;
  const number = count > 1 ? count : events.reduce((n,p)=>n+p.items.length,0);
  const hollow = events.length && events.every(p=>['city','region'].includes(p.precision));
  const clusterIcon = count > 1;
  const radius = clusterIcon ? Math.min(17,12 + Math.log2(count)) :
    events.length ? (number > 1 ? 14 : 10) : Math.max(6,getMarkerRadius(places[0].facilities[0]?.violationCount || 0));
  const options = {radius,fill:fill(hollow && !clusterIcon ? paper : color),stroke:stroke(hollow && !clusterIcon ? ink : edge,2)};
  const mark = events.length && !clusterIcon ? new RegularShape({...options,points:4,angle:0}) : new Circle(options);
  const base = new Style({image:mark,zIndex:active ? 12 : clusterIcon ? 5 : 3,
    text:number > 1 ? new Text({text:String(number),font:'600 11px system-ui',fill:fill(hollow && !clusterIcon ? ink : '#fff'),stroke:stroke('rgba(0,0,0,.26)',1.5)}) : undefined});
  return active ? [new Style({image:new Circle({radius:radius+5,stroke:stroke(ink,2),fill:fill('#ffffff88')}),zIndex:11}),base] : base;
}
const coordinate=(lat,lng)=>fromLonLat([lng,lat]);
function frame(map,target) {
  if (!target) return;
  const view=map.getView();
  view.cancelAnimations();
  const duration=target.immediate || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380;
  if(target.bounds?.length) {
    view.fit(boundingExtent(target.bounds.map(([lat,lng])=>coordinate(lat,lng))),{padding:[34,32,34,32],maxZoom:target.maxZoom ?? 14,duration});
  } else if (Number.isFinite(target.lat) && Number.isFinite(target.lng)) {
    view.animate({center:coordinate(target.lat,target.lng),zoom:target.zoom??11,duration});
  }
}
export default function AtlasCanvas({sites,target,selected,onSelect,onViewport,onCountry,compact=false}) {
  const host=useRef(null), mapState=useRef(null), latest=useRef({});
  latest.current={onViewport,onSelect,onCountry,selected};
  const [detailError,setDetailError]=useState(false);
  const [mapError,setMapError]=useState(false);
  useEffect(()=>{
    // Natural Earth v5.1.2 (public domain), 1:50m countries, lakes, rivers, boundaries and populated places.
    const geography=new VectorSource({url:'/atlas/geography.json',format:new TopoJSON({layerName:'group'}),wrapX:false});
    const base=new VectorLayer({source:geography,style:(f,res)=>{
      const g=f.get('group');
      if(g==='land') return covered[f.get('code')] ? cartography.covered : cartography.land;
      if(g==='lakes' || ((g==='states' || g==='rivers') && res<24000)) return cartography[g];
    }});
    const detailed=new XYZ({url:BASEMAP_URL,maxZoom:19,transition:0,wrapX:false});
    const streets=new TileLayer({source:detailed,minZoom:7,opacity:.85,className:'atlas-streets'});
    const displayNames=new Intl.DisplayNames([currentLocale()],{type:'region'});
    const nameLayer=new VectorLayer({source:geography,declutter:true,maxZoom:7.01,style:(f,res)=>{
      const group=f.get('group'),city=group==='cities';
      if(!city && group!=='countries') return;
      const zoom=Math.log2(156543.034/res);
      if(zoom<Math.max(city ? 4.8 : 1,Number(f.get('zoom'))-(city ? 0 : 1.6))) return;
      let name=f.get('name');
      if (!city && currentLocale()!=='zh-Hant') {
        const code=f.get('code');
        name=/^[A-Z]{2}$/.test(code) ? displayNames.of(code) : f.get('en');
      }
      return labelStyle(name,city);
    }});
    const locations=new VectorSource({wrapX:false});
    const clusters=new Cluster({source:locations,distance:34,wrapX:false});
    const marks=new VectorLayer({source:clusters,style:f=>symbol(f,latest.current.selected)});
    const hints=new VectorSource({wrapX:false});
    const view=new View({center:coordinate(27,105),zoom:3,minZoom:0,maxZoom:19,showFullExtent:true,enableRotation:false});
    const map=new Map({target:host.current,view,controls:[new ScaleLine({minWidth:65})],interactions:interactions({
      onFocusOnly:true,mouseWheelZoom:!compact,altShiftDragRotate:false,pinchRotate:false,zoomDuration:0}),
      layers:[base,new Graticule({strokeStyle:stroke('rgba(108,139,129,.20)',.7),maxZoom:5,targetSize:110,wrapX:false}),streets,nameLayer,
        new VectorLayer({source:hints,style:areaHint}),marks]});
    mapState.current={map,locations,marks,hints,geography,detailed};
    geography.on('featuresloaderror',()=>setMapError(true));
    geography.on('featuresloadend',()=>setMapError(false));
    detailed.on('tileloaderror',()=>setDetailError(true));
    map.on('moveend',()=>{
      const [lng,lat]=toLonLat(view.getCenter());
      latest.current.onViewport?.([lat.toFixed(5),lng.toFixed(5),view.getZoom().toFixed(3)].join(','));
      if(view.getZoom()<=7) setDetailError(false);
    });
    map.on('singleclick',e=>{
      const hit=map.forEachFeatureAtPixel(e.pixel,f=>f,{layerFilter:l=>l===marks,hitTolerance:8});
      if(hit){
        const members=hit.get('features');
        if(members.length>1 && view.getZoom()<18.99){
          const bounds=members.map(f=>{const s=f.get('site');return [s.lat,s.lng]});
          frame(map,{bounds,maxZoom:19});return;
        }
        latest.current.onSelect?.('p:'+members[0].get('site').key);
      } else if (!compact) {
        const region=map.forEachFeatureAtPixel(e.pixel,f=>f.get('group')==='land' && covered[f.get('code')],{layerFilter:l=>l===base});
        if(region && view.getZoom()<7) latest.current.onCountry?.(region);
        else latest.current.onSelect?.('');
      }
    });
    map.on('pointermove',e=>{
      if(e.dragging) return;
      const hit=map.forEachFeatureAtPixel(e.pixel,f=>f,{layerFilter:l=>l===marks,hitTolerance:7});
      host.current.style.cursor=hit ? 'pointer' : 'grab';
      if(hit) {
        const nearby=hit.get('features').map(f=>f.get('site'));
        const names=nearby.flatMap(s=>[...s.points.flatMap(p=>p.items.map(i=>i.plantSite)),...s.facilities.map(f=>f.name)]);
        host.current.title=[...new Set(names)].slice(0,4).map(translate).join(' · ');
      } else host.current.removeAttribute('title');
    });
    return ()=>{clusters.setSource(null);map.setTarget(undefined);map.dispose();mapState.current=null};
  },[compact]);
  useEffect(()=>{
    const {locations,hints}=mapState.current;
    locations.clear();hints.clear();
    for (const site of sites) {
      const xy=coordinate(site.lat,site.lng);
      locations.addFeature(new Feature({geometry:new Point(xy),site}));
      const accuracy=compact ? getCoordinateAccuracy(site.lat,site.lng) : null;
      const radius=site.points.some(p=>p.precision==='industrial-park') ? 1500 : accuracy?.showCircle ? accuracy.meters : 0;
      if(radius) hints.addFeature(new Feature(new CircleGeometry(xy,radius/getPointResolution('EPSG:3857',1,xy,'m'))));
    }
  },[sites,compact]);
  useEffect(()=>{frame(mapState.current.map,target)},[target]);
  useEffect(()=>{mapState.current.marks.changed()},[selected]);
  function zoom(step) {
    const view=mapState.current.map.getView();
    view.cancelAnimations();view.setZoom(view.getZoom()+step);
  }
  return <div className={styles.canvas}>
    <div ref={host} className={styles.surface} tabIndex={0} role="region" aria-label="互動地圖"/>
    <div className={styles.zoom}><button type="button" aria-label="放大地圖" onClick={()=>zoom(1)}><FiPlus/></button><button type="button" aria-label="縮小地圖" onClick={()=>zoom(-1)}><FiMinus/></button></div>
    <div className={styles.credit}><a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">Natural Earth</a> · <span dangerouslySetInnerHTML={{__html:BASEMAP_ATTRIBUTION}} /></div>
    {(detailError || mapError) && <div className={styles.mapNotice} role="status">{mapError ? '區域底圖暫時無法載入' : '街道底圖暫時無法載入'} <button onClick={()=>{const s=mapState.current;if(mapError)s.geography.refresh();if(detailError)s.detailed.refresh();setDetailError(false);setMapError(false)}}>重試</button></div>}
  </div>;
}
