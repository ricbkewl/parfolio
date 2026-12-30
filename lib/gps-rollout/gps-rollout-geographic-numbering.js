/* Geographic corroboration of reconstructed numbering against course-bound OSM hole ways.
 * Fail closed on missing, duplicate, conflicting or incomplete traces.
 * These are independent numbering evidence, not survey-grade ground truth.
 */
const {finitePoint}=require('./gps-rollout-engine');
function meters(a,b){
 if(!finitePoint(a?.lat,a?.lng)||!finitePoint(b?.lat,b?.lng))return Infinity;
 const r=x=>Number(x)*Math.PI/180,p=r(a.lat),q=r(b.lat),h=Math.sin((q-p)/2)**2+Math.cos(p)*Math.cos(q)*Math.sin((r(b.lng)-r(a.lng))/2)**2;
 return 6371008.8*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
function verifyGeographicNumbering({course,numbering,traces=[],sourceUri}={}){
 const n=Number(course?.holes),pairs=numbering?.numbered_pairs||[];
 const fail=(reason,detail={})=>({ok:false,reason,...detail});
 if(![9,18].includes(n)||!sourceUri||!numbering?.ok||pairs.length!==n)return fail('course_bound_numbered_evidence_required');
 const byHole=new Map(),uris=new Set();
 for(const t of traces){
  const k=Number(t.hole_number),raw=t.raw||{},g=raw.geometry;
  if(t.osm_course_uri!==sourceUri||t.valid_number!==true||!Number.isInteger(k)||k<1||k>n||!t.osm_hole_uri||!Array.isArray(g)||g.length<2||g.some(p=>!finitePoint(p.lat,p.lon??p.lng)))continue;
  if(byHole.has(k)||uris.has(t.osm_hole_uri))return fail('duplicate_or_conflicting_numbered_trace',{hole_number:k});
  const a={lat:g[0].lat,lng:g[0].lon??g[0].lng},b={lat:g[g.length-1].lat,lng:g[g.length-1].lon??g[g.length-1].lng};
  if(meters(a,b)<18||meters(a,b)>915)return fail('implausible_numbered_trace',{hole_number:k});
  byHole.set(k,{a,b,uri:t.osm_hole_uri});uris.add(t.osm_hole_uri);
 }
 if(byHole.size!==n)return fail('incomplete_course_bound_traces',{trace_count:byHole.size});
 const seen=new Set(),checks=[];
 for(const p of pairs){
  const k=Number(p.hole_number),t=byHole.get(k);
  if(!t||seen.has(k))return fail('invalid_numbered_pair');
  seen.add(k);
  // OSM golf=hole ways conventionally run tee to green; do not silently reverse.
  const tee=meters(p.tee,t.a),green=meters(p.green,t.b);
  if(tee>50||green>15)return fail('numbered_trace_endpoint_mismatch',{hole_number:k,tee_error_m:tee,green_error_m:green});
  // Reject if a different numbered trace is equally plausible.
  for(const [other,u] of byHole)if(other!==k&&meters(p.tee,u.a)<=50&&meters(p.green,u.b)<=15)return fail('ambiguous_numbered_trace',{hole_number:k,other_hole:other});
  checks.push({hole_number:k,osm_hole_uri:t.uri,tee_error_m:+tee.toFixed(1),green_error_m:+green.toFixed(1)});
 }
 return {ok:true,reason:'course_bound_numbered_osm_endpoints_match',trace_count:n,checks};
}
module.exports={verifyGeographicNumbering};
