const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']);
const editable='input, textarea, select, [contenteditable]:not([contenteditable="false"])';

export function bindMovementInput({frame,doc,pad,stick,stop,skill}){
 const keys=new Set();
 let pointer=null,x=0,z=0;
 function vector(){
  return [x+Number(keys.has('KeyA')||keys.has('ArrowLeft'))-Number(keys.has('KeyD')||keys.has('ArrowRight')),
   z+Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))];
 }
 function idle(){const [a,b]=vector();return !a&&!b;}
 function release(){
  const id=pointer;
  pointer=null;x=z=0;stick.style.transform='none';
  if(id!==null&&pad.hasPointerCapture?.(id))pad.releasePointerCapture(id);
 }
 // Flush an explicit stop before the browser suspends its animation frames.
 function reset(){
  const moving=!idle();
  keys.clear();release();
  if(moving)stop();
 }
 function releasePointer(e){
  if(e.pointerId!==pointer)return;
  const moving=!idle();
  release();
  if(moving&&idle())stop();
 }
 function drag(e){
  if(e.pointerId!==pointer)return;
  if(e.pointerType==='mouse'&&!(e.buttons&1)){releasePointer(e);return;}
  const wasMoving=!idle();
  const b=pad.getBoundingClientRect(),r=b.width*.3;
  const dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2;
  const distance=Math.hypot(dx,dy),length=Math.max(r,distance);
  const centered=distance===0||distance<r*.09;
  x=centered?0:-dx/length;z=centered?0:-dy/length;
  stick.style.transform='translate('+(-x*r)+'px,'+(-z*r)+'px)';
  if(wasMoving&&idle())stop();
 }
 pad.addEventListener('pointerdown',e=>{
  if(pointer!==null||e.button!==0||doc.hidden)return;
  pointer=e.pointerId;
  // Some browser paths can end the pointer before capture is established.
  try{pad.setPointerCapture(pointer);}catch{}
  drag(e);
 });
 pad.addEventListener('pointermove',drag);
 pad.addEventListener('lostpointercapture',releasePointer);
 frame.addEventListener('pointerup',releasePointer,true);
 frame.addEventListener('pointercancel',releasePointer,true);
 frame.addEventListener('keydown',e=>{
  const path=e.composedPath?.()||[];
  if(doc.hidden||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||path.some(n=>n.closest?.(editable)))return;
  if(e.code==='Space'){
   if(path.some(n=>n.closest?.('button,[role=button],a[href]')))return;
   e.preventDefault();if(!e.repeat)skill();return;
  }
  if(!movementKeys.has(e.code))return;
  e.preventDefault();
  // A repeated key event must not restart movement after focus/UI reset.
  if(!e.repeat)keys.add(e.code);
 });
 frame.addEventListener('keyup',e=>{
  const moving=!idle();
  if(keys.delete(e.code)&&moving&&idle())stop();
 },true);
 frame.addEventListener('blur',reset);
 frame.addEventListener('pagehide',reset);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)reset();});
 doc.addEventListener('focusin',e=>{if(e.target?.closest?.(editable))reset();});
 return {reset,vector};
}
