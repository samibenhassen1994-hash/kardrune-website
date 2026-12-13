import {territoryEffects} from './territory-fx.mjs';
import * as T from './vendor/three.module.js';
import {createOptimizedLoader} from './optimized-loader.mjs';
import {createLoadingScreen} from './loading-screen.mjs?v=20261213d';
import {captureRestRig,retargetMotion} from './motion-library.mjs?v=20261208b';
import {Territory,radius} from './territory-engine.mjs?v=2';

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
const homePitch=.47;
let yaw=0,pitch=homePitch,orbit;
$('resetView').onclick=()=>{yaw=0;pitch=homePitch;orbit=null;};
canvas.onpointerdown=e=>{
 if(orbit||e.button!==0)return;
 canvas.setPointerCapture(e.pointerId);orbit=e;
};
canvas.onpointermove=e=>{
 if(orbit?.pointerId!==e.pointerId)return;
 yaw-=(e.clientX-orbit.clientX)*.008;
 pitch=T.MathUtils.clamp(pitch+(e.clientY-orbit.clientY)*.005,.42,1.35);
 orbit=e;
};
canvas.onlostpointercapture=()=>orbit=null;
function enemyMotion(model,clips){
 const mixer=new T.AnimationMixer(model);
 let last=null,previous=0;
 return (action,time)=>{
  if(last===action){if(action)mixer.update(time-previous);previous=time;return;}
  previous=time;last=action;mixer.stopAllAction();mixer.time=0;
  if(!action)return;
  const duration=action.endAt-action.time;
  clips.forEach((clip,j)=>{
   const at=j?duration*.34:0;
   mixer.clipAction(clip).reset().setLoop(T.LoopOnce,1)
    .setDuration(clips.length===1?duration:j?duration-at:duration*.34)
    .startAt(at).play();
  });
  mixer.update(time-action.time);
 };

}
async function run(){
 loading.set(8);
 const [map,manifest,registry,runData,strike]=await Promise.all(['kardrune-territorio.json','optimized/manifest.json','skill-registry.json','motions/motion_79ff04ba971e2027ae71.json','motions/motion_79ff71d728086adeca5d.json'].map(json));
 map.enemySpawnCandidates.push({position:[0,0,-16]});
 const game=new Territory(map,card),hero=game.players[0];
 loading.set(26);
 const [world,asset,wolf,slime,skeleton,foe]=await Promise.all([loader.load(map.asset),loader.load(manifest.heroes[id].url),loader.load('enemy_wolf_with_animation.glb'),loader.load('melma-runica-animata.glb'),loader.load('scheletro-guardiano-rig.glb'),loader.load('territory-goblin.glb')]);
 loading.set(72);
 world.scene.traverse(o=>{if(o.isMesh){if(!o.geometry.attributes.normal)o.geometry.computeVertexNormals();o.material.side=T.DoubleSide;o.material.roughness=1;o.material.metalness=0;}});
 scene.add(world.scene);
 const body=asset.scene,root=place(body,map.referenceCharacterHeightM);
 const mixer=new T.AnimationMixer(body);
 const clips=Object.fromEntries(asset.animations.map(c=>[c.name,c]));
 const runClip=retargetMotion(runData,captureRestRig(body,{restoreBind:false}),'Running').clip;
 const idle=clips.Idle||clips.Waiting,attack=clips.Attack||clips.Heavy_Hammer_Swing||clips.Cast2;
 const cast=clips[card.skillId]||clips.DivineJudgment||clips.ShadowPact||clips.Charged_Axe_Chop||clips.HealingLight||clips.WarFury||clips.Cast3||clips.SpiritBond||clips.FlowerDance||attack;
 let current;
 function play(clip,loop=true){
  if(current?.getClip()===clip)return;
  current?.fadeOut(.12);
  current=mixer.clipAction(clip).reset().setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);
  current.clampWhenFinished=!loop;current.timeScale=loop?1:clip.duration/.9;
  current.fadeIn(.12).play();
 }
 const circle=ring(radius,0x278aff);
 const actors=[root],labels=[null],markers=[ring(.43,0x65edff)];
 const models=[wolf,slime,skeleton,foe];
 const motions=[null,enemyMotion(wolf.scene,[T.AnimationClip.findByName(wolf.animations,'wolf_jump_start'),T.AnimationClip.findByName(wolf.animations,'wolf_jump_end')]),
  enemyMotion(slime.scene,[T.AnimationClip.findByName(slime.animations,'Attacco')]),
  enemyMotion(skeleton.scene,[retargetMotion(strike,captureRestRig(skeleton.scene),'Strike').clip])];
 for(const [index,enemy] of game.players.slice(1).entries()){
  const obj=place(models[index].scene,[1.15,.85,1.75,1.25][index]);
  obj.position.set(enemy.x,0,enemy.z);actors.push(obj);
  const mark=ring(.47,0xff684e);mark.position.set(enemy.x,.06,enemy.z);markers.push(mark);
  const label=document.createElement('div');label.className='enemy';label.innerHTML='<b></b><span></span>';document.body.append(label);labels.push(label);
 }
 const champion=registry.characters.find(c=>c.id===card.hero);
 const presentation=registry.skills.find(s=>s.id===card.skillId)?.presentation;
 const fx=presentation?await territoryEffects(scene,camera,renderer,presentation,actors,champion,card).catch(console.error):null;
 skill.style.backgroundImage='url('+champion.cutin+')';
 $('portrait').style.backgroundImage=skill.style.backgroundImage;
 skill.onclick=()=>game.useSkill();
 addEventListener('keydown',e=>{keys.add(e.code);if(e.code==='Space'){e.preventDefault();if(!e.repeat)game.useSkill();}});
 const projected=new T.Vector3();
 function project(obj,h){
  projected.copy(obj.position);projected.y+=h;projected.project(camera);
  return [(1+projected.x)*innerWidth/2,(1-projected.y)*innerHeight/2];
 }
 let last=0,slow=0;
 const limit=renderer.getPixelRatio();
 function frame(now){
  if(last&&now-last<14){raf=requestAnimationFrame(frame);return;}
  if(last&&now-last<120){
   slow=Math.max(0,slow+(now-last>34?1:-1));
   if(slow>=35&&renderer.getPixelRatio()>1){
    renderer.setPixelRatio(Math.max(1,Math.min(limit,renderer.getPixelRatio()-.15)));slow=0;
   }
  }
  const dt=last?Math.min(.06,(now-last)/1000):0;last=now;
  const right=x+Number(keys.has('KeyA')||keys.has('ArrowLeft'))-Number(keys.has('KeyD')||keys.has('ArrowRight'));
  const forward=z+Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'));
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const dx=right*cos+forward*sin,dz=forward*cos-right*sin;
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
  play(!hero.hp?clips.Defeat||clips.Dead:hero.action?(hero.action.kind==='skill'?cast:attack):moving?runClip:idle,!hero.action&&hero.hp>0);
  mixer.update(dt);
  if(hero.action){
   const t=(game.time-hero.action.time)/(hero.action.impactAt-hero.action.time);
   const shift=t<.55?-.14*t/.55:t<1?-.14+.53*(t-.55)/.45:.39*Math.max(0,1-(game.time-hero.action.impactAt)/.32);
   root.position.x+=Math.sin(root.rotation.y)*shift;root.position.z+=Math.cos(root.rotation.y)*shift;
  }
  const scale=Math.max(1,Math.min(1.7,.78/camera.aspect));
  const distance=8*scale,offset=distance*Math.cos(pitch);
  camera.position.set(hero.x-sin*offset,.6+distance*Math.sin(pitch),hero.z-cos*offset);
  camera.lookAt(hero.x,.6,hero.z);camera.updateMatrixWorld();
  const dot=$('dot');dot.style.left=(hero.x+30)/.6+'%';dot.style.top=(30-hero.z)/.6+'%';
  dot.style.transform='translate(-50%,-50%) rotate('+yaw+'rad)';
  for(const event of game.drain()){
   fx?.event(event);
   if(event.type==='skill')skill.animate([{transform:'scale(1.12)'},{transform:'scale(1)'}],350);
   if(event.type==='damage'||event.type==='heal'){
    const [left,top]=project(actors[event.target],1.9);
    const el=document.createElement('div');el.className='damage';el.textContent=(event.type==='heal'?'+':'−')+event.amount;
    el.style.cssText='left:'+left+'px;top:'+top+'px;color:'+(event.type==='heal'?'#86ffaf':event.critical?'gold':event.target?'white':'#ff8787');
    document.body.append(el);setTimeout(()=>el.remove(),720);
   }
  }
  circle.material.color.setHex(target?0xff3345:0x278aff);
  for(let i=1;i<actors.length;i++){
   const q=game.players[i],obj=actors[i],label=labels[i];
   const visible=q.hp>0&&camera.position.distanceToSquared(obj.position)<36**2;
   if(visible!==obj.visible){
    obj.visible=markers[i].visible=visible;label.hidden=!visible;
   }
   if(!visible)continue;
   obj.rotation.y=Math.atan2(hero.x-q.x,hero.z-q.z);
   motions[i]?.(q.action,game.time);
   const thrust=q.action?Math.sin(Math.PI*(game.time-q.action.time)/(q.action.endAt-q.action.time)):0;
   obj.position.set(q.x+Math.sin(obj.rotation.y)*thrust*.41,i===4?.17*thrust:0,q.z+Math.cos(obj.rotation.y)*thrust*.41);
   const [u,v]=project(obj,[0,1.4,1.1,2,1.55][i]);label.hidden=projected.z>1||projected.z< -1;label.style.transform='translate('+(u-31)+'px,'+v+'px)';
   if(label.dataset.life!==String(q.hp)){label.dataset.life=q.hp;label.lastChild.textContent=q.hp;label.firstChild.style.transform='scaleX('+q.hp/q.maxHp+')';}
  }
  if($('value').dataset.life!==String(hero.hp)){
   $('value').dataset.life=hero.hp;$('value').textContent=hero.hp+' / '+hero.maxHp+' HP';$('life').style.transform='scaleX('+hero.hp/hero.maxHp+')';
  }
  const wait=Math.ceil(hero.cooldowns.skill-game.time);
  const disabled=!target||!game.canQueue(0,'skill');
  if(skill.disabled!==disabled)skill.disabled=disabled;
  const text=hero.used.armed||hero.used.manualSkill?'✓':wait>0?wait+'s':card.skillName;
  if(skill.textContent!==text)skill.textContent=text;
  fx?.draw(game.time);
  renderer.render(scene,camera);
  if(!hero.hp){$('restart').hidden=false;return;}
  raf=requestAnimationFrame(frame);
 }
 loading.set(95);frame(performance.now());await loading.finish();
}
run().catch(e=>{console.error(e);loading.error();});
addEventListener('pagehide',()=>{cancelAnimationFrame(raf);abort.abort();loader.dispose();renderer.dispose();renderer.forceContextLoss();},{once:true});
