import * as T from './vendor/three.module.js';

// A shared annulus plus two selection outlines. Picking uses the camera ray
// against each upright body, avoiding CPU skinning and testing every triangle.
export function battleTargets({scene,camera,renderer,fighters},slots,heroes,health){
 const canvas=renderer.domElement,abort=new AbortController(),geometry=new T.RingGeometry(.84,1,48);
 const materials=[0x239aff,0xff354b,0xffde74].map(color=>new T.MeshBasicMaterial({color,toneMapped:false,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 const marks=Array.from({length:8},(_,i)=>{
  const mesh=new T.Mesh(geometry,materials[i<3?0:i<6?1:2]);
  mesh.rotation.x=-Math.PI/2;mesh.scale.setScalar(i<6?.85:1.04);mesh.visible=false;
  scene.add(mesh);return mesh;
 });
 const caster=new T.Raycaster(),uv=new T.Vector2(),foot=new T.Vector3(),head=new T.Vector3(),nearest=new T.Vector3();
 let tap=null,players=[];
 const on=(type,fn)=>canvas.addEventListener(type,fn,{signal:abort.signal});
 on('pointerdown',e=>{tap=e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;});
 on('pointermove',e=>{if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>8)tap=null;});
 on('pointercancel',()=>tap=null);
 on('pointerup',e=>{
  if(!tap||tap.id!==e.pointerId)return;
  tap=null;
  const rect=canvas.getBoundingClientRect();
  uv.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
  camera.updateMatrixWorld();caster.setFromCamera(uv,camera);
  let picked=-1,best=Infinity;
  players.forEach((p,i)=>{
   if(p.hp<=0)return;
   const pos=fighters[slots[i]].model.position;
   foot.set(pos.x,.16,pos.z);head.set(pos.x,Math.max(1,(fighters[slots[i]].height||heroes[i].height||3)-.22),pos.z);
   const distance=caster.ray.distanceSqToSegment(foot,head,nearest);
   const depth=nearest.distanceToSquared(caster.ray.origin);
   // Prefer the body closest to the tap in screen space. Only use
   // depth as a tie-breaker when two projected bodies overlap.
   const score=distance/Math.max(1,depth)+depth*1e-10;
   if(distance<.84*.84&&score<best){best=score;picked=i;}
  });
  if(picked>=0)health[picked].click();
 });
 return {
  update(team,selected){
   players=team;
   marks.forEach((mesh,k)=>{
    const i=k<6?k:k===6?selected:team[selected]?.nextTarget;
    mesh.visible=team[i]?.hp>0;
    if(mesh.visible){const p=fighters[slots[i]].model.position;mesh.position.set(p.x,.047,p.z);}
   });
  },
  dispose(){abort.abort();marks.forEach(m=>scene.remove(m));geometry.dispose();materials.forEach(m=>m.dispose());}
 };
}
