import * as T from './vendor/three.module.js';
import {createOptimizedLoader} from './optimized-loader.mjs';
import {createLoadingScreen} from './loading-screen.mjs?v=20261213d';
import {boneKey} from './motion-library.mjs?v=20261208b';
import {Territory,radius} from './territory-engine.mjs';

const $=id=>document.getElementById(id);
const loading=createLoadingScreen();
const abort=new AbortController();
const json=async url=>(await fetch(url,{signal:abort.signal})).json();
const card=JSON.parse(decodeURIComponent(location.hash.slice(1)));
const id=({athena:'atena',hades:'ade'})[card.hero]||card.hero;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,1,.1,65);
const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
const loader=createOptimizedLoader(renderer,abort.signal);
let raf;
function resize(){
 camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(1300000/(innerWidth*innerHeight))));
 renderer.setSize(innerWidth,innerHeight,false);
}
resize();addEventListener('resize',resize);
scene.background=new T.Color(0x779393);scene.fog=new T.Fog(0x779393,16,36);
scene.add(new T.HemisphereLight(0xfff6df,0x8992ad,1.65));
const sun=new T.DirectionalLight(0xffe6bd,2.1);sun.position.set(-6,10,5);scene.add(sun);
const keys=new Set(),pad=$('pad'),skill=$('skill');
let pointer=null,x=0,z=0;
function reset(){keys.clear();pointer=null;x=z=0;$('stick').style.transform='none';}
function drag(e){
 if(e.pointerId!==pointer)return;
 const b=pad.getBoundingClientRect(),r=b.width*.3;
 const dx=e.clientX-b.left-b.width/2,dy=e.clientY-b.top-b.height/2;
 const length=Math.max(r,Math.hypot(dx,dy));
 x=-dx/length;z=-dy/length;
 $('stick').style.transform='translate('+(-x*r)+'px,'+(-z*r)+'px)';
}
pad.onpointerdown=e=>{if(pointer!==null)return;pointer=e.pointerId;pad.setPointerCapture(pointer);drag(e);};
pad.onpointermove=drag;
pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(pointer===e.pointerId)reset();};
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',reset);
document.addEventListener('visibilitychange',reset);
$('restart').onclick=()=>location.reload();
function ring(r,color){
 const o=new T.Mesh(new T.RingGeometry(r-.055,r,80),new T.MeshBasicMaterial({color,transparent:true,opacity:.87,depthWrite:false,side:T.DoubleSide}));
 o.rotation.x=-Math.PI/2;o.position.y=.065;scene.add(o);return o;
}
function place(body,height){
 const box=new T.Box3().setFromObject(body,true),group=new T.Group();
 const s=height/(box.max.y-box.min.y);
 group.scale.setScalar(s);group.add(body);group.position.y=-box.min.y*s;
 const root=new T.Group();root.add(group);scene.add(root);return root;
}
function walkTracks(model,walk){
 const basis=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2),inverse=basis.clone().invert();
 const tracks=[],times=walk.frames.map((_,i)=>i/walk.fps);
 model.updateMatrixWorld(true);
 const inv=model.getWorldQuaternion(new T.Quaternion()).invert();
 model.traverse(b=>{
  if(!b.isBone)return;
  const key=boneKey(b.name);if(!walk.frames[0][key])return;
  const rest=inv.clone().multiply(b.getWorldQuaternion(new T.Quaternion()));
  const start=b.quaternion.clone().multiply(rest.clone().invert()).multiply(basis),end=inverse.clone().multiply(rest);
  const values=walk.frames.flatMap(frame=>start.clone().multiply(new T.Quaternion().fromArray(frame[key])).multiply(end).toArray());
  tracks.push(new T.QuaternionKeyframeTrack(b.uuid+'.quaternion',times,values));
 });
 return new T.AnimationClip('TerritoryWalk',-1,tracks);
}
async function run(){
 loading.set(8);
 const [map,manifest,registry,walk]=await Promise.all(['kardrune-territorio.json','optimized/manifest.json','skill-registry.json','entrance-walk.json'].map(json));
 const game=new Territory(map,card),hero=game.players[0];
 loading.set(26);
 const [world,asset,foe]=await Promise.all([loader.load(map.asset),loader.load(manifest.heroes[id].url),loader.load('territory-goblin.glb')]);
 loading.set(72);
 world.scene.traverse(o=>{if(o.isMesh){if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();o.material.side=T.DoubleSide;o.material.roughness=1;o.material.metalness=0;}});
 scene.add(world.scene);
 const body=asset.scene,root=place(body,map.referenceCharacterHeightM);
 const mixer=new T.AnimationMixer(body);
 const clips=Object.fromEntries(asset.animations.map(c=>[c.name,c]));
 const walkClip=clips.Walking||walkTracks(body,walk);
 const idle=clips.Idle||clips.Waiting,attack=clips.Attack||clips.Heavy_Hammer_Swing||clips.Cast2;
 const cast=clips[card.skillId]||clips.DivineJudgment||clips.ShadowPact||clips.Charged_Axe_Chop||clips.HealingLight||clips.WarFury||clips.Cast3||clips.SpiritBond||clips.FlowerDance||attack;
 let current;
 function play(clip,loop=true){
  if(current?.getClip()===clip)return;
  current?.fadeOut(.12);
  current=mixer.clipAction(clip).reset().setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);
  current.clampWhenFinished=!loop;current.timeScale=loop?(clip===walkClip?1.55:1):clip.duration/.9;
  current.fadeIn(.12).play();
 }
 const circle=ring(radius,0x68dbff);
 const actors=[root],labels=[null],markers=[ring(.43,0x65edff)];
 for(const enemy of game.players.slice(1)){
  const obj=place(foe.scene.clone(true),1.25);
  obj.position.set(enemy.x,0,enemy.z);actors.push(obj);
  const mark=ring(.47,0xff684e);mark.position.set(enemy.x,.06,enemy.z);markers.push(mark);
  const label=document.createElement('div');label.className='enemy';label.innerHTML='<b></b><span></span>';document.body.append(label);labels.push(label);
 }
 skill.style.backgroundImage='url('+registry.characters.find(c=>c.id===card.hero).cutin+')';
 skill.onclick=()=>game.useSkill();
 addEventListener('keydown',e=>{keys.add(e.code);if(e.code==='Space'){e.preventDefault();if(!e.repeat)game.useSkill();}});
 const projected=new T.Vector3();
 function project(obj,h){
  projected.copy(obj.position);projected.y+=h;projected.project(camera);
  return [(1+projected.x)*innerWidth/2,(1-projected.y)*innerHeight/2];
 }
 let last=0,flash=0;
 function frame(now){
  const dt=last?Math.min(.06,(now-last)/1000):0;last=now;
  const dx=x+Number(keys.has('KeyA')||keys.has('ArrowLeft'))-Number(keys.has('KeyD')||keys.has('ArrowRight'));
  const dz=z+Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
  const oldX=hero.x,oldZ=hero.z;
  game.move(dx,dz,dt);game.advance(dt);
  const moving=oldX!==hero.x||oldZ!==hero.z;
  root.position.set(hero.x,0,hero.z);
  for(const mark of [circle,markers[0]]){mark.position.x=hero.x;mark.position.z=hero.z;}
  const target=game.target(0),victim=game.players[hero.action?.target||target];
  if(hero.action||moving){
   const yaw=hero.action?Math.atan2(victim.x-hero.x,victim.z-hero.z):Math.atan2(dx,dz);
   const diff=yaw-root.rotation.y;root.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-22*dt));
  }
  play(!hero.hp?clips.Defeat||clips.Dead:hero.action?(hero.action.kind==='skill'?cast:attack):moving?walkClip:idle,!hero.action&&hero.hp>0);
  mixer.update(dt);
  const scale=Math.max(1,Math.min(1.7,.78/camera.aspect));
  camera.position.set(hero.x,7.8*scale,hero.z-5.3*scale);camera.lookAt(hero.x,0,hero.z+.85);camera.updateMatrixWorld();
  for(const event of game.drain()){
   if(event.type==='skill')flash=now+500;
   if(event.type==='damage'||event.type==='heal'){
    const [left,top]=project(actors[event.target],1.9);
    const el=document.createElement('div');el.className='damage';el.textContent=(event.type==='heal'?'+':'−')+event.amount;
    el.style.cssText='left:'+left+'px;top:'+top+'px;color:'+(event.type==='heal'?'#86ffaf':event.critical?'gold':event.target?'white':'#ff8787');
    document.body.append(el);setTimeout(()=>el.remove(),720);
   }
  }
  circle.material.color.setHex(now<flash?0xffdb60:target?0xffad48:0x68dbff);
  for(let i=1;i<actors.length;i++){
   const q=game.players[i],obj=actors[i],label=labels[i];
   obj.visible=markers[i].visible=q.hp>0;label.hidden=!q.hp;
   if(!q.hp)continue;
   obj.rotation.y=Math.atan2(hero.x-q.x,hero.z-q.z);
   obj.position.y=q.action?.time!=null?.17*Math.sin(Math.PI*(game.time-q.action.time)/.9):0;
   const [u,v]=project(obj,1.55);label.style.transform='translate('+(u-31)+'px,'+v+'px)';
   if(label.dataset.life!==String(q.hp)){label.dataset.life=q.hp;label.lastChild.textContent=q.hp;label.firstChild.style.transform='scaleX('+q.hp/q.maxHp+')';}
  }
  if($('value').dataset.life!==String(hero.hp)){
   $('value').dataset.life=hero.hp;$('value').textContent=hero.hp+' / '+hero.maxHp+' HP';$('life').style.transform='scaleX('+hero.hp/hero.maxHp+')';
  }
  const wait=Math.ceil(hero.cooldowns.skill-game.time);
  skill.disabled=!target||!game.canQueue(0,'skill');
  const text=hero.used.armed||hero.used.manualSkill?'✓':wait>0?wait+'s':card.skillName;
  if(skill.textContent!==text)skill.textContent=text;
  renderer.render(scene,camera);
  if(!hero.hp){$('restart').hidden=false;return;}
  raf=requestAnimationFrame(frame);
 }
 loading.set(95);frame(performance.now());await loading.finish();
}
run().catch(e=>{console.error(e);loading.error();});
addEventListener('pagehide',()=>{cancelAnimationFrame(raf);abort.abort();loader.dispose();renderer.dispose();renderer.forceContextLoss();},{once:true});
