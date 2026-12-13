import * as T from './vendor/three.module.js';
import {clone} from './vendor/SkeletonUtils.js';
import {captureRestRig,retargetMotion} from './motion-library.mjs?v=20261208b';

export function crowd({loader,manifest,place,scene,runData,camera,ring,asset,id}){
 const peers=new Map(),assets=new Map([[id,Promise.resolve(asset)]]);
 function remove(p){
  p.tag.remove();p.pin.remove();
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
  p.obj=place(body,1.7);p.obj.position.set(p.x,0,p.z);p.mixer=mixer;p.mark=ring(.39,0x71ffd4);
 }
 const point=new T.Vector3();
 return {
  update(rows){
   const keep=new Set();
   for(const [key,hero,name,x,z] of rows){
    keep.add(key);
    if(!peers.has(key))enter(key,hero,name,x,z).catch(console.error);
    const p=peers.get(key);if(!p)continue;
    p.x=x;p.z=z;p.pin.style.left=(x+30)/.6+'%';p.pin.style.top=(30-z)/.6+'%';
   }
   for(const [key,p] of peers)if(!keep.has(key)){remove(p);peers.delete(key);}
  },
  draw(dt){
   for(const p of peers.values()){
    if(!p.obj)continue;
    const pos=p.obj.position,dx=p.x-pos.x,dz=p.z-pos.z,k=1-Math.exp(-14*dt);
    pos.x+=dx*k;pos.z+=dz*k;
    point.set(pos.x,2,pos.z).project(camera);
    p.obj.visible=p.mark.visible=Math.abs(point.x)<1.4&&Math.abs(point.y)<1.5&&point.z<1&&point.z> -1&&camera.position.distanceToSquared(pos)<26**2;
    p.tag.hidden=!p.obj.visible;
    if(!p.obj.visible)continue;
    p.mark.position.set(pos.x,.07,pos.z);
    const moving=dx*dx+dz*dz>.002;
    if(moving)p.obj.rotation.y=Math.atan2(dx,dz);
    const next=moving?p.move:p.idle;
    if(next!==p.action){p.action?.fadeOut(.12);p.action=next.reset().fadeIn(.12).play();}
    p.mixer.update(dt);
    p.tag.style.transform='translate('+((1+point.x)*innerWidth/2)+'px,'+((1-point.y)*innerHeight/2)+'px) translateX(-50%)';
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
  others.update(data.peers||[]);
  ended=data.state!=='running';
 };
 return {
  command:type=>send({type}),
  step(dx,dz,dt,now){
   if(!frame||ended)return;
   if(now-last>=95||((dx!==prevX||dz!==prevZ)&&now-last>45)){
    send({type:'move',x:T.MathUtils.clamp(dx,-1,1),z:T.MathUtils.clamp(dz,-1,1)});
    last=now;prevX=dx;prevZ=dz;
   }
   clock=Math.min(.1,clock+dt);game.time=frame.time+clock;
   frame.players.forEach(([x,z],i)=>{
    const p=game.players[i],k=1-Math.exp(-20*dt);
    p.x+=(x-p.x)*k;p.z+=(z-p.z)*k;
   });
  }
 };
}
