export function bindOrbit(element,send){
 let yaw=-.765,zoom=1,last=null,distance=null;const pointers=new Map();
 element.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;element.setPointerCapture?.(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);last=e.clientX;});
 element.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;const old=pointers.get(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);if(pointers.size===2){const [a,b]=[...pointers.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(distance)zoom=Math.max(.55,Math.min(1.7,zoom*distance/d));distance=d;}else{yaw+=(e.clientX-old[0])*.008;}send({yaw,zoom});});
 for(const name of ['pointerup','pointercancel'])element.addEventListener(name,e=>{pointers.delete(e.pointerId);distance=null;last=null;});
 element.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.55,Math.min(1.7,zoom*Math.exp(e.deltaY*.001)));send({yaw,zoom});},{passive:false});
}
