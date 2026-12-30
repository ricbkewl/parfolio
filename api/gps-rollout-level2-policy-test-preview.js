/* Preview-only geographic numbering regression. Synthetic fixtures, no database writes. */
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 if(process.env.VERCEL_ENV!=='preview')return res.status(404).json({error:'not_found'});
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 try{
  const {verifyGeographicNumbering}=require('../lib/gps-rollout/gps-rollout-geographic-numbering');
  const {level2RecoveryDecision}=require('../lib/gps-rollout/gps-rollout-level2-recovery');
  const course={holes:18},sourceUri='fixture:course';
  const pairs=Array.from({length:18},(_,i)=>({hole_number:i+1,tee_index:i,green_index:i,global_score:2,green_fairway_m:10,tee:{lat:34+i*.001,lng:-117},green:{lat:34+i*.001,lng:-116.997}}));
  const traces=pairs.map(p=>({osm_course_uri:sourceUri,osm_hole_uri:'fixture:hole:'+p.hole_number,hole_number:p.hole_number,valid_number:true,raw:{geometry:[{lat:p.tee.lat,lon:p.tee.lng},{lat:p.green.lat,lon:p.green.lng}]}}));
  function check(name,ps,ts,expected,opts={}){
   const numbering={ok:true,numbering_verified:true,numbered_pairs:ps,route_aware:true,summary:{route_over_400:0,route_median_m:100,route_average_m:100,route_max_m:200,average_numbering_cost:.3,max_numbering_cost:.8}};
   if(!opts.noEvidence)numbering.geographic_verification=verifyGeographicNumbering({course,numbering,traces:ts,sourceUri:opts.noSource?null:sourceUri});
   const result=level2RecoveryDecision({course,assignment:{pairs:ps},numbering});
   return {name,expected,actual:result.ok,pass:result.ok===expected,reason:result.reason,geographic_reason:numbering.geographic_verification?.reason||null};
  }
  const swapped=pairs.map((p,i)=>({...p,hole_number:i===0?2:i===1?1:p.hole_number}));
  const reversed=pairs.map((p,i)=>i===0?{...p,tee:p.green,green:p.tee}:p);
  const weak=pairs.map(p=>({...p,global_score:5}));
  const tests=[check('verified endpoints',pairs,traces,true),check('scorecard and route only',pairs,traces,false,{noEvidence:true}),check('swapped equal-length holes',swapped,traces,false),check('reversed direction',reversed,traces,false),check('missing trace',pairs,traces.slice(0,17),false),check('duplicate trace',pairs,[...traces,traces[0]],false),check('missing course binding',pairs,traces,false,{noSource:true}),check('weak geometry cannot override',weak,traces,false)];
  const ok=tests.every(t=>t.pass);return res.status(ok?200:500).json({ok,tests,production_write:false});
 }catch(e){return res.status(500).json({ok:false,error:String(e?.message||e)});}
};
