// Estimate the server clock from the shortest round trip, independent of device time.
export async function sceneStart(data,loading){
 loading.set(98);
 if(!data?.syncScene){await loading.finish();return performance.now();}
 return new Promise((resolve,reject)=>{
  let samples=0,best=Infinity,offset=0,timer,timeout;
  const {matchId,round}=data;
  function ping(){parent.postMessage({type:'scene_ready',matchId,round,sent:performance.now()},location.origin);}
  function stop(){clearInterval(timer);clearTimeout(timeout);removeEventListener('message',receive);}
  function receive(e){
   const d=e.data;
   if(e.source!==parent||e.origin!==location.origin||d?.type!=='scene_clock'||d.matchId!==matchId||d.round!==round)return;
   const now=performance.now(),rtt=now-d.sent;
   if(rtt<0||!Number.isFinite(rtt)||!Number.isFinite(d.serverTime))return;
   if(rtt<best){best=rtt;offset=d.serverTime-(now+d.sent)/2;}
   samples++;
   if(!Number.isFinite(d.startAt))return;
   if(samples<3&&d.startAt-offset-now>450)return;
   stop();loading.set(100);
   const target=d.startAt-offset;
   function reveal(t){if(t<target)return requestAnimationFrame(reveal);loading.dispose();resolve(target);}
   requestAnimationFrame(reveal);
  }
  addEventListener('message',receive);timer=setInterval(ping,250);
  timeout=setTimeout(()=>{stop();reject(Error('Scene synchronization timeout'));},90000);ping();
 });
}
