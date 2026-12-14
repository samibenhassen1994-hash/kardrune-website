import * as T from './vendor/three.module.js';
import {createOptimizedLoader} from './optimized-loader.mjs';

export function preview(slot,reduced){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.setPixelRatio(Math.min(1.7,devicePixelRatio));
 renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=1.28;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,40);
 camera.position.set(0,0,8);
 const key=new T.DirectionalLight(0xffebce,2.1),rim=new T.DirectionalLight(0x9fe5ff,3);
 key.position.set(3,5,4);rim.position.set(-2,3,-3);
 scene.add(new T.HemisphereLight(0xfff8fa,0xb7c5e0,1.9),key,rim);
 const canvas=renderer.domElement;
 slot.append(canvas);
 let current,mixer,raf,last=0,controller,disposed=false,extent=1;
 function layout(){
  const {clientWidth:w,clientHeight:h}=slot;
  if(!w||!h||disposed)return;
  renderer.setSize(w,h,false);
  const a=w/h,scale=Math.max(1.14,extent/a);
  Object.assign(camera,{left:-scale*a,right:scale*a,top:scale,bottom:-scale});
  camera.updateProjectionMatrix();renderer.render(scene,camera);
 }
 const observer=new ResizeObserver(layout);observer.observe(slot);
 function tick(now){
  if(disposed||!current||document.hidden)return;
  if(now-last>=33){mixer.update(Math.min(.06,(now-last)/1000));last=now;renderer.render(scene,camera);}
  if(!reduced)raf=requestAnimationFrame(tick);
 }
 function resume(){cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);}
 document.addEventListener('visibilitychange',resume);
 let drag;
 canvas.onpointerdown=e=>{drag=e.clientX;canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{
  if(drag==null||!current)return;
  current.rotation.y+=(e.clientX-drag)*.016;drag=e.clientX;
  renderer.render(scene,camera);
 };
 canvas.onlostpointercapture=()=>drag=null;
 function release(root){
  const resources=new Set();
  root.traverse(n=>{
   if(n.geometry)resources.add(n.geometry);
   if(n.skeleton)resources.add(n.skeleton);
   for(const mat of [n.material].flat())if(mat){
    resources.add(mat);for(const v of Object.values(mat))if(v?.isTexture)resources.add(v);
   }
  });
  for(const item of resources){item.dispose();item.image?.close?.();}
 }
 function clear(){
  controller?.abort();cancelAnimationFrame(raf);canvas.hidden=true;
  if(current){mixer.stopAllAction();scene.remove(current);release(current);current=mixer=null;}
 }
 return {async show(hero){
  clear();
  const task=controller=new AbortController();
  const loader=createOptimizedLoader(renderer,task.signal);
  try{
   const manifest=await (await fetch('optimized/manifest.json',{signal:task.signal})).json();
   const id=({athena:'atena',hades:'ade'})[hero]||hero;
   const gltf=await loader.load(manifest.heroes[id].url);
   if(task.signal.aborted){release(gltf.scene);return;}
   const body=gltf.scene;
   mixer=new T.AnimationMixer(body);
   const idle=gltf.animations.find(c=>/idle|waiting/i.test(c.name));
   if(idle)mixer.clipAction(idle).play();
   mixer.update(0);
   const box=new T.Box3().setFromObject(body,true),size=box.getSize(new T.Vector3());
   const scale=2/size.y,center=box.getCenter(new T.Vector3());
   extent=size.x/size.y*.86;
   const anchor=new T.Group();anchor.add(body);anchor.position.copy(center).multiplyScalar(-scale);anchor.scale.setScalar(scale);
   current=new T.Group();current.add(anchor);current.rotation.y=-.22;scene.add(current);
   canvas.hidden=false;layout();resume();
  }finally{loader.dispose();}
 },dispose(){
  disposed=true;clear();observer.disconnect();document.removeEventListener('visibilitychange',resume);
  renderer.dispose();renderer.forceContextLoss();canvas.remove();
 }};
}
