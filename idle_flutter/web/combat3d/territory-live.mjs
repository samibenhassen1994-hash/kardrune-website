import {prediction,timeline} from './territory-net.mjs';
import {peerNameplate} from './territory-nameplate.mjs?v=1';
import {territoryEffects} from './territory-fx.mjs?v=7';
import * as T from './vendor/three.module.js';
import {clone} from './vendor/SkeletonUtils.js';
import {captureRestRig,retargetMotion} from './motion-library.mjs?v=20261208b';

export function crowd({ui,loader,manifest,place,scene,runData,camera,ring,asset,id,actors,registry,renderer}){
 const peers=new Map(),assets=new Map([[id,Promise.resolve(asset)]]);
 function remove(p){
  clearTimeout(p.bubble.timer);p.bubble.remove();p.fx?.dispose();p.tag.remove();p.pin.remove();
  if(p.obj){scene.remove(p.obj,p.mark);p.mark.geometry.dispose();p.mark.material.dispose();
   p.obj.traverse(n=>n.skeleton?.dispose());}
 }
 async function enter(key,hero,name,x,z){
  const model=({athena:'atena',hades:'ade'})[hero]||hero;
  if(!manifest.heroes[model])return;
  const plate=peerNameplate(name,ui.levelLabel,()=>ui.profile(key));
  const tag=plate.element,pin=document.createElement('i');document.body.append(tag);
  pin.className='pin';document.getElementById('map').append(pin);
  const bubble=document.createElement('div');bubble.hidden=true;bubble.className='speech';document.body.append(bubble);
  const p={bubble,tag,plate,pin,x,z,model,aim:new T.Object3D()};peers.set(key,p);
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
   const fx=await territoryEffects(scene,camera,renderer,config,[p.obj,...actors.slice(1,-1),p.aim],null,{hero});
   if(peers.get(key)!==p)fx.dispose();
   else {p.fx=fx;if(p.attack)fx.event(p.attack);}
  }
 }
 const point=new T.Vector3();
 return {
  speak(row){
   const b=peers.get(row.id)?.bubble;if(!b)return;
   b.textContent=row.text;b.hidden=false;clearTimeout(b.timer);b.timer=setTimeout(()=>b.hidden=true,4000);
  },
  position(key){return peers.get(key)?.obj?.position;},
  update(rows,combat=[]){
   const keep=new Set();
   for(const [key,hero,name,x,z] of rows){
    keep.add(key);
    if(!peers.has(key))enter(key,hero,name,x,z).catch(console.error);
    const p=peers.get(key);if(!p)continue;
    const info=combat.find(c=>c.id===key);
    p.skill=info?.skill;
    if(p.friendly!==!!info?.profile?.[5]){
     p.friendly=!!info?.profile?.[5];p.pin.classList.toggle('friend',p.friendly);
    }
    const caption=info?.action?.kind==='skill'?ui.skill(p.skill):null;
    p.plate.update(name,info?.profile,caption);
    if(info?.action&&info.action.id!==p.attack?.id)p.fx?.event(info.action);
    p.attack=info?.action;
    p.running=Math.hypot(x-p.x,z-p.z)>.008;
    p.x=x;p.z=z;p.pin.style.left=(x+30)/.6+'%';p.pin.style.top=(30-z)/.6+'%';
   }
   for(const [key,p] of peers)if(!keep.has(key)){remove(p);peers.delete(key);}
  },
  interpolate(rows,t){
   for(const [key,,,x,z] of rows){
    const p=peers.get(key);if(!p)continue;
    p.renderX=p.x+(x-p.x)*t;p.renderZ=p.z+(z-p.z)*t;
   }
  },
  draw(dt,time){
   for(const p of peers.values()){
    if(!p.obj)continue;
    const pos=p.obj.position,dx=(p.renderX??p.x)-pos.x,dz=(p.renderZ??p.z)-pos.z;
    pos.x+=dx;pos.z+=dz;
    point.set(pos.x,2,pos.z).project(camera);
    p.obj.visible=p.mark.visible=Math.abs(point.x)<1.4&&Math.abs(point.y)<1.5&&point.z<1&&point.z> -1&&camera.position.distanceToSquared(pos)<26**2;
    const u=(1+point.x)*innerWidth/2,v=(1-point.y)*innerHeight/2;
    const halfPlate=Math.min(64,innerWidth/4);
    const screenX=T.MathUtils.clamp(u,halfPlate,innerWidth-halfPlate);
    p.tag.hidden=!p.obj.visible||u<0||u>innerWidth||v<42||v>innerHeight;
    if(!p.tag.hidden)p.tag.style.transform='translate('+screenX+'px,'+v+'px) translate(-50%,-100%)';
    if(!p.bubble.hidden){
     const gap=p.tag.hidden?0:p.plate.skill.hidden?43:58;
     p.bubble.style.visibility=p.obj.visible?'visible':'hidden';
     p.bubble.style.transform='translate('+screenX+'px,'+(v-gap)+'px) translate(-50%,-100%)';
    }
    if(p.attack?.peer)p.aim.position.copy(peers.get(p.attack.peer)?.obj?.position||actors[0].position);
    p.fx?.draw(time);
    if(!p.obj.visible)continue;
    p.mark.position.set(pos.x,.07,pos.z);
    const moving=dx*dx+dz*dz>.0000001;
    const a=p.attack,goal=a?.peer?p.aim:actors[a?.target];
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
   }
  }
 };
}
export function connect(card,game,others,stats,ui){
 const url=new URL(card.live.url);
 if(url.protocol!=='wss:'||url.pathname!=='/adventure')throw Error('Adventure URL');
 url.searchParams.set('ticket',card.live.ticket);url.searchParams.set('card',card.id);
 if(game.players.some(q=>q.type===4))url.searchParams.set('boss','1');
 const socket=new WebSocket(url);
 const local=prediction(game),remote=timeline();
 let ended=false,received=false,lastPing=-Infinity;
 const send=m=>{if(socket.readyState===1){socket.send(JSON.stringify(m));stats.sent();}};
 ui.bind(send);
 socket.onopen=()=>{send({type:'ready'});send({type:'autoAttack',enabled:game.autoAttack});};
 function stop(){
  if(ended)return;
  const command=local.command(0,0,performance.now());
  if(command)send(command);
 }
 socket.onclose=()=>{if(!ended)game.state='error';};
 function disconnect(){
  if(socket.readyState>=2)return;
  ended=true;
  try{send({type:'quit'});}finally{socket.close(1000,'exit');}
 }
 ui.disconnect=disconnect;
 addEventListener('pagehide',disconnect,{once:true});
 // Prizes and snapshots carry a session total, never an amount to add locally.
 function confirmed(earned){
  if(Number.isSafeInteger(earned)&&earned>=0)game.earned=Math.max(game.earned||0,earned);
 }
 socket.onmessage=e=>{
  stats.received();
  const data=JSON.parse(e.data);
  const now=performance.now();
  if(data.type==='pong'){stats.pong(now-data.stamp,now);return;}
  if(data.type==='prize'&&data.amount>0&&!data.error&&!ended){
   confirmed(data.earned); // compatibility with the previous server during rollout
   if(Number.isSafeInteger(data.pendingDuel)&&data.pendingDuel>=0)
    game.pendingDuel=Math.max(game.pendingDuel||0,data.pendingDuel);
  }
  if(data.type==='room')game.contestSelf=data.self;
  if(data.type){ui.receive(data,others);return;}
  if(data.state==='error'){game.state='error';ended=true;return;}
  stats.packet(now);received=true;
  if(data.state!=='running')ended=true;
  local.reconcile(data,now);
  remote.push(data);
 };
 function apply(data){
  confirmed(data.earned);
  const pending=Number.isSafeInteger(data.pendingDuel)?data.pendingDuel:0;
  game.snapshotPendingDuel=data.state==='running'?pending:0;
  game.pendingDuel=data.state==='running'?Math.max(game.pendingDuel||0,pending):0;
  game.duelPaid=data.duelPaid||0;
  game.contest=data.contest||null;
  Object.assign(game,{duels:data.duels,kills:data.kills,remaining:data.remaining,serverExitTicks:data.exitTicks,daily:data.daily,state:data.state,paid:data.paid,level:data.level,xp:data.xp,required:data.required,loot:data.loot,potions:data.potions??0,time:data.time,
   opening:data.opening===null?null:{start:data.opening}});
  game.events.push(...data.events);
  data.opened.forEach((v,i)=>game.chests[i].opened=v);
  game.players[0].cooldowns.skill=data.cooldown;
  game.players[0].nextAuto=data.nextBasic??0;
  data.players.forEach(([, ,hp,maxHp,action,heading,walking,state,deadAt],i)=>{
   const q=game.players[i];
   if(q)Object.assign(q,{hp,maxHp,action,heading,walking,state,deadAt,available:true});
  });
  const boss=game.players.find(p=>p.type===4);
  if(boss&&data.players.length<game.players.length)Object.assign(boss,{hp:0,action:null,deadAt:null,available:false});
  ui.update(data.peers||[],data.combat||[],data.group);
  game.opponents=(data.peers||[]).filter(([id])=>!data.combat?.find(c=>c.id===id)?.profile?.[5]);
  others.update(data.peers||[],data.combat);
  for(const entry of data.combat||[]){
   for(const hit of entry.hits)game.events.push({...hit,ally:true});
  }
  game.players.forEach((p,i)=>{p.focus=data.focus?.[i];});
 }
 return {
  stop,
  command:(type,detail={})=>send({type,...detail}),
  step(dx,dz,dt,now){
   if(!received)return;
   if(!ended){
    if(now-lastPing>=5000){lastPing=now;send({type:'ping',stamp:performance.now()});}
    const length=Math.max(1,Math.hypot(dx,dz));
    const cmd=local.command(dx/length,dz/length,now);
    if(cmd)send(cmd);
    local.step(dx,dz,dt,now);
   }
   const {a,b,t,time}=remote.sample(dt,apply);
   game.time=time;
   others.interpolate(b.peers||[],t);
   for(let i=1;i<a.players.length;i++){
    const [x,z]=a.players[i],[bx,bz]=b.players[i],p=game.players[i];
    p.x=x+(bx-x)*t;p.z=z+(bz-z)*t;
   }
  }
 };
}
