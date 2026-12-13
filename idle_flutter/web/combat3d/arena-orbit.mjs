export function createArenaOrbit(canvas,camera,T,centered=false){
 const cx=centered?0:.6;
 const abort=new AbortController(),points=new Map();let yaw=Math.atan2(-18,19),pitch=.55,zoom=1,pinch=0;
 canvas.style.touchAction='none';
 const on=(name,fn,extra={})=>canvas.addEventListener(name,fn,{signal:abort.signal,...extra});
 on('pointerdown',e=>{points.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);pinch=0;});
 on('pointermove',e=>{const old=points.get(e.pointerId);if(!old)return;points.set(e.pointerId,[e.clientX,e.clientY]);if(points.size===2){const [a,b]=[...points.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch&&d)zoom=Math.max(.55,Math.min(1.4,zoom*pinch/d));pinch=d;}else{yaw-=(e.clientX-old[0])*.006;pitch=Math.max(.2,Math.min(1.25,pitch+(e.clientY-old[1])*.004));}});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])on(name,e=>{points.delete(e.pointerId);pinch=0;});
 on('wheel',e=>{e.preventDefault();zoom=Math.max(.55,Math.min(1.4,zoom*Math.exp(e.deltaY*.001)));},{passive:false});
 return {apply(){const r=(camera.aspect<1?40:30)*zoom,c=Math.cos(pitch);camera.position.set(cx+Math.sin(yaw)*r*c,1.7+Math.sin(pitch)*r,Math.cos(yaw)*r*c);camera.lookAt(cx,1.7,0);},dispose(){abort.abort();points.clear();}};
}
