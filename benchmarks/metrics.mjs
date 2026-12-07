export function summarize(samples){
 const s=samples.filter(n=>Number.isFinite(n)&&n>0),sorted=[...s].sort((a,b)=>a-b),mean=s.reduce((a,b)=>a+b,0)/s.length;
 const tail=sorted.slice(Math.max(0,sorted.length-Math.max(1,Math.ceil(sorted.length*.01))));
 return {frames:s.length,averageFps:s.length?1000/mean:null,onePercentLowFps:tail.length?1000/(tail.reduce((a,b)=>a+b,0)/tail.length):null,meanFrameMs:s.length?mean:null,p95FrameMs:sorted[Math.max(0,Math.ceil(sorted.length*.95)-1)]??null,stuttersOver50ms:s.filter(x=>x>50).length,freezesOver250ms:s.filter(x=>x>250).length};
}
export function resources(entries){return {transferBytes:entries.reduce((n,r)=>n+(r.transferSize||0),0),encodedBytes:entries.reduce((n,r)=>n+(r.encodedBodySize||0),0),cacheLikely:entries.filter(r=>r.transferSize===0&&r.encodedBodySize>0).length,unmeasurable:entries.filter(r=>!r.transferSize&&!r.encodedBodySize).length};}
