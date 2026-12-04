import * as T from './vendor/three.module.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {createStylizedRenderer} from './stylized-renderer.mjs';
import {captureRestRig,createMotionLibrary,retargetMotion} from './motion-library.mjs';
import {prepareBasicMotions} from './basic-motions.mjs';
import {ACTIVE,compatible} from './realtime-engine.mjs';
import {createAdventure,LEVEL} from './adventure-engine.mjs';
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const stage=document.querySelector('.stage'),canvas=document.querySelector('canvas');
let renderer,scene,camera,art,observer,frame=0,last=0,acc=0,engine,hero,registry,catalog,disposed=false,loading=false;
const actors={},library=createMotionLibrary();
const loader=new GLTFLoader();
const num=(name,def,min,max)=>{const raw=query.get(name);const n=raw===null?def:Number(raw);return Number.isFinite(n)&&n>=min&&n<=max?Math.trunc(n):def;};
const status=t=>{$('status').textContent=t;};
function free(root){
 const geometries=new Set(),materials=new Set(),textures=new Set();
 root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of [].concat(o.material||[])){materials.add(m);for(const v of Object.values(m))if(v?.isTexture)textures.add(v);}});
 geometries.forEach(x=>x.dispose());materials.forEach(x=>x.dispose());textures.forEach(x=>x.dispose());
}
function play(a,name,loop=false){
 const clip=a.actions[name];if(!clip)return false;
 a.mixer.stopAllAction();clip.reset().setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);clip.clampWhenFinished=!loop;clip.play();a.current=name;return true;
}
async function actor(key,root,clips,height){
 const wrapper=new T.Group();root.updateMatrixWorld(true);
 let rig=null;try{rig=captureRestRig(root);}catch(e){if(key==='hero')throw e;}
 const box=new T.Box3().setFromObject(root),size=box.max.y-box.min.y;
 if(!Number.isFinite(size)||size<=0)throw Error('Invalid model bounds');
 root.scale.multiplyScalar(height/size);root.updateMatrixWorld(true);
 const scaled=new T.Box3().setFromObject(root);root.position.y-=scaled.min.y;
 wrapper.add(root);wrapper.position.x=key==='hero'?-2.2:2.2;wrapper.rotation.y=key==='hero'?Math.PI/2:-Math.PI/2;
 const mixer=new T.AnimationMixer(root),actions={};for(const clip of clips)actions[clip.name]=mixer.clipAction(clip);
 const a={model:wrapper,root,mixer,actions,rig,attack:'Attack',hit:'Hit',skill:'Attack',run:clips.find(c=>/run|walk/i.test(c.name))?.name||clips[0]?.name};
 if(rig){try{const basic=await prepareBasicMotions(a,key==='hero'?hero.hero:'sam',catalog.clips,library,retargetMotion);a.attack=basic.attack;a.hit=basic.hit;}catch(e){console.warn('Retarget unavailable',key,e);}}
 if(key==='hero')a.skill=actions[hero.skill]?hero.skill:(actions.DivineJudgment?'DivineJudgment':a.attack);
 art.characters(root);scene.add(wrapper);actors[key]=a;idle(a);return a;
}
function idle(a){if(!play(a,'Idle',true)&&!play(a,'Waiting',true)){a.mixer.stopAllAction();a.current='rest';}}
function ui(){
 if(!engine)return;const [p,g]=engine.players;
 for(const [id,x] of [['hero',p],['enemy',g]]){const meter=$(id+'-hp');meter.max=x.maxHp;meter.value=x.hp;$(id+'-stats').textContent=Math.ceil(x.hp)+' / '+x.maxHp+' HP · ATK '+x.attack+' · CRIT '+x.crit+'%';}
 $('clock').textContent=Math.ceil(LEVEL.duration-engine.time)+' s';
 const active=ACTIVE.has(p.skill),left=Math.max(0,p.cooldowns.skill-engine.time);
 $('cooldown').textContent=!active?'Passive':p.used.manualSkill?'Used':p.queued?'Queued':left>0?Math.ceil(left)+' s':'Ready';
 $('skill').disabled=!(engine.state==='running'&&!p.queued&&(engine.available(0,'skill')||engine.canQueue(0,'skill')));
 $('retry').disabled=engine.state!=='finished';$('start').disabled=engine.state!=='ready'||!actors.zeus;
}
function events(){
 for(const e of engine.drain()){
  const a=actors[e.actor===0?'hero':'zeus'],target=actors[e.target===0?'hero':'zeus'];
  if(e.type==='action'){a.action=e;play(a,e.presentationSkill?a.skill:a.attack);}
  if(e.type==='action_end'){a.action=null;idle(a);}
  if(e.type==='damage'){
   target.flash=engine.time+.25;
   if(!engine.players[e.target].action&&engine.players[e.target].hp>0)play(target,target.hit);
   $('damage').textContent=(e.target===1?'Goblin ':'Hero ')+(e.critical?'CRIT ':'')+'−'+e.amount;
   damageUntil=engine.time+.75;
  }
  if(e.type==='finish'){
   const won=engine.previewReward()>0;
   for(const [i,key] of ['hero','zeus'].entries()){const f=actors[key];f.action=null;const dead=engine.players[i].hp<=0; if(!play(f,dead?'Defeat':won&&i===0?'Victory':'Idle',!dead)&&dead)f.model.rotation.z=i===1?-.9:.9;}
   status(won?'VICTORY':e.reason==='timeout'?'TIME EXPIRED':'DEFEAT');
   $('result').textContent=won?'◆ +'+engine.previewReward()+' Shards (preview only)':'No reward. Try again.';
  }
 }ui();
}
let damageUntil=0;
function reset(){
 engine=createAdventure(hero);acc=0;last=0;damageUntil=0;$('damage').textContent='';$('result').textContent='';
 for(const a of Object.values(actors)){a.model.rotation.z=0;a.action=null;idle(a);}
 status('Ready · defeat the goblin');ui();
}
function tick(now){
 if(disposed||document.hidden)return;
 const dt=last?Math.min(.10,(now-last)/1000):0;last=now;
 if(engine?.state==='running'){acc+=dt;while(acc>=1/60&&engine.state==='running'){engine.step();events();acc-=1/60;}if(engine.time>=damageUntil)$('damage').textContent='';}
 for(const [i,key] of ['hero','zeus'].entries()){const a=actors[key];if(!a)continue;const p=engine?.players[i];if(p){const q=engine.players[1-i],moving=engine.state==='running'&&!p.action&&Math.abs(p.x-q.x)>engine.range(i)+.15;if(moving&&a.run&&a.current!==a.run)play(a,a.run,true);if(!moving&&a.current===a.run&&!p.action)idle(a);let offset=0;if(a.action&&(!a.actions[a.action.presentationSkill?a.skill:a.attack])){const t=(engine.time-a.action.time)/(a.action.endAt-a.action.time);offset=Math.sin(Math.PI*Math.max(0,Math.min(1,t)))*.65*(i?-1:1);}a.model.position.x=p.x+offset;}a.mixer.update(dt);}
 art.update(actors);renderer.render(scene,camera);frame=requestAnimationFrame(tick);
}
function visibility(){cancelAnimationFrame(frame);last=0;if(!document.hidden&&!disposed)frame=requestAnimationFrame(tick);}
async function importMonster(files){
 if(loading||actors.zeus)return;loading=true;status('Importing goblin…');let url;
 try{
  const glb=files.find(f=>/\.glb$/i.test(f.name)),fbx=files.find(f=>/\.fbx$/i.test(f.name)),png=files.find(f=>/\.png$/i.test(f.name));
  if(glb){const data=await loader.parseAsync(await glb.arrayBuffer(),location.href);await actor('zeus',data.scene,data.animations,2.2);}
  else{
   if(!fbx||!png)throw Error('Select both FBX and PNG from the ZIP.');
   // Version matches the checked-in Three.js r187. This loader is only fetched for FBX imports.
   const {FBXLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/loaders/FBXLoader.js');
   url=URL.createObjectURL(png);const manager=new T.LoadingManager();manager.setURLModifier(u=>u.startsWith('blob:')||u.startsWith('data:')?u:url);
   const root=new FBXLoader(manager).parse(await fbx.arrayBuffer(),'');
   const texture=await new T.TextureLoader().loadAsync(url);texture.colorSpace=T.SRGBColorSpace;
   root.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material||[])){m.map=texture;m.color?.set(0xffffff);m.needsUpdate=true;}});
   await actor('zeus',root,root.animations,2.2);
  }
  $('asset').hidden=true;reset();
 }catch(e){status('Goblin import failed: '+e.message+' · try a GLB export.');}
 finally{if(url)URL.revokeObjectURL(url);loading=false;}
}
async function boot(){
 renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;
 scene=new T.Scene();camera=new T.PerspectiveCamera(34,1,.1,80);camera.position.set(0,10.8,16.8);camera.lookAt(0,1.6,0);
 art=createStylizedRenderer(renderer,scene);
 observer=new ResizeObserver(()=>{const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.position.set(0,w<h?12:10.8,w<h?21:16.8);camera.lookAt(0,1.6,0);camera.updateProjectionMatrix();});observer.observe(stage);
 [registry,catalog]=await Promise.all(['skill-registry.json','motion-catalog.json'].map(async url=>{const r=await fetch(url);if(!r.ok)throw Error(url);return r.json();}));
 const selected=registry.characters.find(c=>c.id===query.get('hero'))||registry.characters.find(c=>c.id==='sam');
 const skill=compatible(selected.id,query.get('skill'))?query.get('skill'):registry.skills.find(s=>compatible(selected.id,s.id)).id;
 hero={hero:selected.id,skill,hp:num('hp',240,50,5000),attack:num('attack',45,1,300),crit:num('crit',8,0,25)};
 $('hero-name').textContent=selected.name;$('skill').title=registry.skills.find(s=>s.id===skill)?.name||skill;
 const [arena,model]=await Promise.all([loader.loadAsync('RoyalArena.glb'),loader.loadAsync(selected.model)]);
 scene.add(arena.scene);art.arena(arena.scene);await actor('hero',model.scene,model.animations,selected.height);
 engine=createAdventure(hero);ui();frame=requestAnimationFrame(tick);
 try{const response=await fetch('GoblinLootrunner.glb');if(!response.ok)throw Error('Missing model');const bytes=await response.arrayBuffer();const model=await loader.parseAsync(bytes,location.href);await actor('zeus',model.scene,model.animations,2.2);reset();}
 catch(e){
  try{
   const names=['GoblinLootrunner.fbx','GoblinLootrunner.png'];
   const files=await Promise.all(names.map(async name=>{
    const response=await fetch(name);
    if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('Missing '+name);
    return new File([await response.blob()],name);
   }));
   await importMonster(files);
   if(!actors.zeus)throw Error('Model import failed');
  }catch(error){$('asset').hidden=false;status('Import the Meshy goblin to begin');}
 }
}
$('files').onchange=e=>void importMonster(Array.from(e.target.files));
$('start').onclick=()=>{if(engine?.state!=='ready'||!actors.zeus)return;engine.start();status('BATTLE');events();};
$('retry').onclick=()=>{if(engine?.state==='finished')reset();};
$('skill').onclick=()=>{if(engine?.requestSkill())events();};
document.addEventListener('visibilitychange',visibility);
window.addEventListener('pagehide',e=>{if(e.persisted){cancelAnimationFrame(frame);last=0;return;}disposed=true;cancelAnimationFrame(frame);observer?.disconnect();document.removeEventListener('visibilitychange',visibility);for(const a of Object.values(actors)){a.mixer.stopAllAction();a.mixer.uncacheRoot(a.root);}if(scene)free(scene);art?.dispose();library.clear();renderer?.dispose();},{once:false});
window.addEventListener('pageshow',e=>{if(e.persisted)visibility();});
boot().catch(e=>{status('Arena unavailable: '+e.message);console.error(e);});
