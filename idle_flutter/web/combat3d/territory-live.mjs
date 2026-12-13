import {territoryEffects} from './territory-fx.mjs?v=7';
import * as T from './vendor/three.module.js';
import {clone} from './vendor/SkeletonUtils.js';
import {captureRestRig,retargetMotion} from './motion-library.mjs?v=20261208b';

export function crowd({loader,manifest,place,scene,runData,camera,ring,asset,id,actors,registry,renderer}){
 const peers=new Map(),assets=new Map([[id,Promise.resolve(asset)]]);
 function remove(p){
  p.fx?.dispose();p.tag.remove();p.pin.remove();
  if(p.obj){scene.remove(p.obj,p.mark);p.mark.geometry.dispose();p.mark.material.dispose();
   p.obj.traverse(n=>n.skeleton?.dispose());}
 }
 async function enter(key,hero,name,x,z){
  const model=({athena:'atena',hades:'ade'})[hero]||hero;
  if(!manifest.heroes[model])return;
  const tag=document.createElement('div'),pin=document.createElement('i');
  tag.textContent=name;tag.className='ally';document.body.append(tag);
  pin.className='pin';document.getElementById('map').append(pin);
  const p={tag,pin,x,z,model};peers.set(key,p);
  if(!assets.has(model))assets.set(model,loader.load(manifest.heroes[model].url));
  const gltf=await assets.get(model);
  if(peers.get(key)!==p)return;
  const body=clone(gltf.scene),mixer=new T.AnimationMixer(body);
  const run=retargetMotion(runData,captureRestRig(body,{restoreBind:false}),'Running').clip;
  p.move=mixer.clipAction(run);p.idle=mixer.clipAction(gltf.animations.find(c=>['Idle','Waiting'].includes(c.name))||run);
  p.clips=Object.fromEntries(gltf.animations.map(c=>[c.name,c]));
  p.obj=place(body,1.7);p.obj.position.set(p.x,0,p.z);p.mixer=mixer;p.mark=ring(.39,0x71ffd4);
  const config=registry.skills.find(s=>s.id===p.skill)?.presentation;
  if(config){
   const fx=await territoryEffects(scene,camera,renderer,config,[p.obj,...actors.slice(1)],null,{hero});
   if(peers.get(key)!==p)fx.dispose();
   else {p.fx=fx;if(p.attack)fx.event(p.attack);}
  }
 }
 const point=new T.Vector3();
 return {
  position(key){return peers.get(key)?.obj?.position;},
  update(rows,combat=[]){
   const keep=new Set();
   for(const [key,hero,name,x,z] of rows){
    keep.add(key);
    if(!peers.has(key))enter(key,hero,name,x,z).catch(console.error);
    const p=peers.get(key);if(!p)continue;
    const info=combat.find(c=>c.id===key);
    p.skill=info?.skill;
    const caption=info?.action?.kind==='skill'?registry.skills.find(s=>s.id===p.skill)?.name:null;
    const label=caption?name+' ✦ '+caption:name;
    if(p.tag.textContent!==label)p.tag.textContent=label;
    if(info?.action&&info.action.id!==p.attack?.id)p.fx?.event(info.action);
    p.attack=info?.action;
    p.running=Math.hypot(x-p.x,z-p.z)>.008;
    p.x=x;p.z=z;p.pin.style.left=(x+30)/.6+'%';p.pin.style.top=(30-z)/.6+'%';
   }
   for(const [key,p] of peers)if(!keep.has(key)){remove(p);peers.delete(key);}
  },
  draw(dt,time){
   for(const p of peers.values()){
    if(!p.obj)continue;
    const pos=p.obj.position,dx=p.x-pos.x,dz=p.z-pos.z,k=1-Math.exp(-14*dt);
    pos.x+=dx*k;pos.z+=dz*k;
    point.set(pos.x,2,pos.z).project(camera);
    p.obj.visible=p.mark.visible=Math.abs(point.x)<1.4&&Math.abs(point.y)<1.5&&point.z<1&&point.z> -1&&camera.position.distanceToSquared(pos)<26**2;
    p.tag.hidden=!p.obj.visible;
    p.fx?.draw(time);
    if(!p.obj.visible)continue;
    p.mark.position.set(pos.x,.07,pos.z);
    const moving=p.running&&dx*dx+dz*dz>.0001;
    const a=p.attack,goal=actors[a?.target];
    if(a&&goal){
     p.obj.rotation.y=Math.atan2(goal.position.x-pos.x,goal.position.z-pos.z);
     const c=p.clips;
     const attack=c.Attack||c.Heavy_Hammer_Swing||c.Cast2;
     const clip=a.kind==='skill'?(c[a.skillId]||c.DivineJudgment||c.SovereignTide||c.ShadowPact||c.WarFury||c.HealingLight||c.Cast3||attack):attack;
     if(clip){
      const act=p.mixer.clipAction(clip);
      if(p.strike!==a.id){
       p.action?.fadeOut(.08);p.strike=a.id;p.action=act;
       act.reset().setLoop(T.LoopOnce,1).setDuration(a.endAt-a.time).fadeIn(.08).play();
       act.clampWhenFinished=true;
      }
      act.time=clip.duration*T.MathUtils.clamp((time-a.time)/(a.endAt-a.time),0,.999);
      p.mixer.update(dt);
     }
    }else{
    if(moving)p.obj.rotation.y=Math.atan2(dx,dz);
    const next=moving?p.move:p.idle;
    if(next!==p.action){p.action?.fadeOut(.12);p.action=next.reset().fadeIn(.12).play();}
    p.mixer.update(dt);
    }
    point.copy(pos).project(camera);
    p.tag.style.transform='translate('+((1+point.x)*innerWidth/2)+'px,'+((1-point.y)*innerHeight/2+14)+'px) translateX(-50%)';
   }
  }
 };
}
export function connect(card,game,others){
 const url=new URL(card.live.url);
 if(url.protocol!=='wss:'||url.pathname!=='/adventure')throw Error('Adventure URL');
 url.searchParams.set('ticket',card.live.ticket);url.searchParams.set('card',card.id);
 const socket=new WebSocket(url);
 let last=-Infinity,frame,clock=0,ended=false,prevX,prevZ;
 const send=m=>{if(socket.readyState===1)socket.send(JSON.stringify(m));};
 socket.onopen=()=>send({type:'ready'});
 socket.onclose=()=>{if(!ended)game.state='error';};
 addEventListener('pagehide',()=>socket.close(),{once:true});
 socket.onmessage=e=>{
  const data=JSON.parse(e.data);
  if(data.state==='error'){game.state='error';ended=true;return;}
  frame=data;clock=0;
  Object.assign(game,{state:data.state,paid:data.paid,level:data.level,xp:data.xp,required:data.required,loot:data.loot,time:data.time,
   opening:data.opening===null?null:{start:data.opening}});
  game.events.push(...data.events);
  data.opened.forEach((v,i)=>game.chests[i].opened=v);
  game.players[0].cooldowns.skill=data.cooldown;
  data.players.forEach(([, ,hp,maxHp,action,heading,walking,state],i)=>Object.assign(game.players[i],{hp,maxHp,action,heading,walking,state}));
  others.update(data.peers||[],data.combat);
  for(const entry of data.combat||[]){
   for(const hit of entry.hits)game.events.push({...hit,ally:true});
  }
  game.players.forEach((p,i)=>{p.focus=data.focus?.[i];});
  ended=data.state!=='running';
 };
 return {
  command:type=>send({type}),
  step(dx,dz,dt,now){
   if(!frame||ended)return;
   const edge=!!(dx||dz)!==!!(prevX||prevZ);
   if(edge||now-last>=95||((dx!==prevX||dz!==prevZ)&&now-last>45)){
    send({type:'move',x:T.MathUtils.clamp(dx,-1,1),z:T.MathUtils.clamp(dz,-1,1)});
    last=now;prevX=dx;prevZ=dz;
   }
   clock=Math.min(.1,clock+dt);game.time=frame.time+clock;
   frame.players.forEach(([x,z],i)=>{
    const p=game.players[i],k=1-Math.exp(-(i?20:32)*dt);
    if(Math.hypot(x-p.x,z-p.z)<.004){p.x=x;p.z=z;return;}
    p.x+=(x-p.x)*k;p.z+=(z-p.z)*k;
   });
  }
 };
}
