// Presets are budgets, not FPS promises. Auto starts conservatively; frame timing
// adjusts resolution only, avoiding expensive material/shadow rebuilds mid-fight.
const preset=(id,dpr,minScale,shadowMapSize,environment,effectBudget,secondaryFX)=>Object.freeze({id,dpr,minScale,maxScale:1,targetFrameMs:1000/60,shadowMapSize,environment,effectBudget,secondaryFX,bloom:false});
export const QUALITY_PRESETS=Object.freeze({
 'ultra-low':preset('ultra-low',.8,.6,0,false,12,false),
 low:preset('low',1,.65,0,false,24,false),
 medium:preset('medium',1.25,.7,0,true,48,true),
 high:preset('high',1.75,.75,1024,true,80,true),
});
export const QUALITY_STORAGE_KEY='kardrune.pvp3d.quality.v1';
export function resolveQuality(mode='auto',hints={}) {
 if(QUALITY_PRESETS[mode])return QUALITY_PRESETS[mode];
 if(mode==='auto' && (hints.deviceMemory<=2 || hints.hardwareConcurrency<=2))return QUALITY_PRESETS['ultra-low'];
 if(mode==='auto' && (hints.deviceMemory<=4 || hints.hardwareConcurrency<=4))return QUALITY_PRESETS.low;
 return QUALITY_PRESETS.medium;
}
export function loadQuality(storage){try{const mode=(storage??globalThis.localStorage)?.getItem(QUALITY_STORAGE_KEY);return mode==='auto'||QUALITY_PRESETS[mode]?mode:'auto';}catch{return 'auto';}}
export function saveQuality(mode,storage){if(mode!=='auto'&&!QUALITY_PRESETS[mode])return false;try{const target=storage??globalThis.localStorage;if(!target)return false;target.setItem(QUALITY_STORAGE_KEY,mode);return true;}catch{return false;}}
export function createAdaptiveResolution({quality=QUALITY_PRESETS.medium,onChange=()=>{}}={}) {
 let config=quality,scale=1,average=0,badSince=null,goodSince=null,lastChange=-Infinity;
 function reset(){average=0;badSince=goodSince=null;lastChange=-Infinity;}
 function sample(frameMs,nowMs){
  if(!Number.isFinite(frameMs)||frameMs<=0||frameMs>150||!Number.isFinite(nowMs)){average=0;badSince=goodSince=null;return scale;}
  average=average?average*.92+frameMs*.08:frameMs;
  const overloaded=average>config.targetFrameMs*1.22;
  const headroom=average<config.targetFrameMs*.86;
  badSince=overloaded?(badSince??nowMs):null;goodSince=headroom?(goodSince??nowMs):null;
  if(nowMs-lastChange<3000)return scale;
  let next=scale;
  if(badSince!==null&&nowMs-badSince>=1500)next=Math.max(config.minScale,scale-.1);
  else if(goodSince!==null&&nowMs-goodSince>=6000)next=Math.min(config.maxScale,scale+.05);
  next=Math.round(next*100)/100;
  if(next!==scale){scale=next;lastChange=nowMs;badSince=goodSince=null;onChange(scale);}
  return scale;
 }
 return {get scale(){return scale;},get averageFrameMs(){return average;},sample,reset,setQuality(next){config=next;scale=next.maxScale;reset();onChange(scale);}};
}
