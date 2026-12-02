import { useMemo } from 'react';
import AtlasCanvas from './AtlasCanvas';
import { getCoordinateAccuracy } from '../lib/coordinate-precision';
import { mapSites } from '../lib/atlas-sites';

export default function FacilityMap({lat,lng,name,violationCount,city,state}) {
  const sites=useMemo(()=>mapSites([{lat,lng,name,city,state,violationCount}],[]),[lat,lng,name,city,state,violationCount]);
  const target=useMemo(()=>({lat,lng,zoom:getCoordinateAccuracy(lat,lng).showCircle ? 12 : 14,immediate:true}),[lat,lng]);
  return <AtlasCanvas sites={sites} target={target} compact/>;
}
