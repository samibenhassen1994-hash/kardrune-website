import {Territory,sessionSeconds} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {interact,monstersTick,emptyLoot} from '../../idle_flutter/web/combat3d/territory-session.mjs';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

import {social,duelStep,payDuel} from './expedition.js';
const dayMs=86400000;
export async function credit(db,id,uid,loot,now=Date.now()){
 const {shards,green,blue,red}=loot;
 // The quota check, unique run and wallet trigger share a single SQLite write.
 const result=await db.prepare(`INSERT INTO adventure_extractions(run_id,uid,shards,green,blue,red,created_at)
  SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE
  (SELECT count(*) FROM adventure_extractions WHERE uid=?2 AND created_at>=?8 AND created_at<?9)<2
  ON CONFLICT(run_id) DO NOTHING`)
  .bind(id,uid,shards,green,blue,red,now,now-now%dayMs,now-now%dayMs+dayMs).run();
 return (result.meta??result).changes>0;
}
export function snapshot(g){
 return {duels:g.duels,earned:g.earned||0,kills:g.kills,remaining:g.remaining,exitTicks:g.exitTicks,daily:g.daily,time:g.time,level:g.level,xp:g.xp,required:g.required,loot:g.loot,state:g.state,
  opening:g.opening?.start??null,opened:g.chests.map(c=>c.opened),events:g.drain(),
  players:g.players.map(p=>[+p.x.toFixed(3),+p.z.toFixed(3),p.hp,p.maxHp,p.action,p.heading,p.walking,p.state]),cooldown:g.players[0].cooldowns.skill};
}
export function input(s,msg){
 if(!s.ready||s.game.state!=='running')return;
 if(msg.type==='move'&&[msg.x,msg.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)){
  if(msg.seq!==undefined&&(!Number.isSafeInteger(msg.seq)||msg.seq<1||msg.seq<=(s.received||0)))return;
  s.received=msg.seq;
  (s.commands??=[]).push({x:msg.x,z:msg.z,moved:Date.now(),ack:msg.seq||0});
 }else if(msg.type==='skill'){if(s.game.partyId)s.game.wantsSkill=true;else s.game.useSkill();}
 else if(msg.type==='open')interact(s.game);
}
// The room owns the monsters and clock. Each participant owns their hero, loot and XP.
export function advanceRoom(room,active,now){
 if(!active.length)return;
 const party=active.map(s=>s.game);
 const world=room.territory??={mobs:party[0].players.slice(1),tick:0,last:now,carry:0,deadline:now+sessionSeconds*1000};
 for(const s of active){
  const g=s.game;
  g.remaining=Math.max(0,(world.deadline-now)/1000);
  if(!g.remaining){g.state='expired';g.loot=emptyLoot();continue;}
  if(!g.partyId){
   g.partyId=s.id;g.tick=world.tick;g.time=g.tick/60;
   g.players.splice(1,world.mobs.length,...world.mobs);
  }
 }
 world.carry+=Math.max(0,Math.min(.2,(now-world.last)/1000))*60;
 world.last=now;
 while(world.carry>=1){
  world.carry--;world.tick++;
  const alive=active.filter(s=>s.game.state==='running');
  if(!alive.length)break;
  const leader=alive[0].game;
  for(const s of alive){
   const tickTime=now-world.carry*1000/60;
   while(s.commands?.length&&s.commands[0].moved<=tickTime){
    Object.assign(s,s.commands.shift());s.consumed=0;
   }
   if(tickTime-s.moved<1600){
    s.game.move(s.x,s.z,1/60);
    s.consumed++;
   }
  }
  if(leader.tick%3===0){
   monstersTick(leader,alive.map(s=>s.game));
   world.mobs=leader.players.slice(1);
  }
  for(const s of alive)if(s.game.state==='running'){
   duelStep(s,alive);s.game.wantsSkill=false;
  }
 }
}
const capacity=12;

// One coordinator serializes admission. No await between finding and taking a seat.
export function matchAdventure(lobby,request){
 const rooms=lobby.rooms??=new Set();
 const uid=request.headers.get('X-Player');
 let available;
 const now=Date.now();
 for(const room of rooms){
  if(room.explorers.has(uid))return new Response('Already playing',{status:409});
  if(room.territory?.deadline<=now||room.explorers.size>=capacity)continue;
  if(!available||room.explorers.size>available.explorers.size)available=room;
 }
 const room=available??{env:lobby.env,state:lobby.state,onEmpty:()=>rooms.delete(room)};
 const result=joinAdventure(room,request);
 if(result.status===101)rooms.add(room);
 return result;
}

export function joinAdventure(room,request){
 const sessions=room.explorers??=new Map();
 const uid=request.headers.get('X-Player'),card=JSON.parse(request.headers.get('X-Card'));
 if(!uid||!card||sessions.has(uid)||sessions.size>=capacity)return new Response('Room unavailable',{status:409});
 const [client,ws]=Object.values(new WebSocketPair());
 const game=new Territory(map,card);
 game.daily=card.daily||0;game.day=Math.floor(Date.now()/dayMs);
 const s={uid,game,ws,x:0,z:0,window:Date.now(),count:0,seen:Date.now(),id:crypto.randomUUID(),hero:card.hero,name:decodeURIComponent(request.headers.get('X-Name')).slice(0,22)};
 sessions.set(uid,s);ws.accept();
 function end(){
  if(sessions.get(uid)!==s)return;
  sessions.delete(uid);
  const rest=[...sessions.values()].filter(b=>b.group&&b.group===s.group);
  if(rest.length===1)rest[0].group=null;
  if(!sessions.size){
   clearTimeout(room.exploreTimer);room.exploreTimer=null;room.territory=null;room.chat=[];room.onEmpty?.();
  }
  try{ws.close(1000,'end');}catch{}
 }
 ws.addEventListener('close',end);ws.addEventListener('error',end);
 ws.addEventListener('message',e=>{
  if(sessions.get(uid)!==s)return;
  if(typeof e.data!=='string'||e.data.length>768)return end();
  try{
   const msg=JSON.parse(e.data);
   if(msg.type==='quit')return end();
   s.seen=Date.now();
   if(s.seen-s.window>=1000){s.count=0;s.window=s.seen;}
   if(++s.count>60)return end();
   if(msg.type==='ping'&&Number.isFinite(msg.stamp)){
    ws.send(JSON.stringify({type:'pong',stamp:msg.stamp}));return;
   }
   if(msg.type==='ready'&&!s.ready){s.ready=true;s.last=s.seen;
    ws.send(JSON.stringify({type:'room',self:s.id,log:room.chat||[]}));}
   else if(['chat','invite','accept','leave'].includes(msg.type))social(room,s,msg,s.seen);
   else input(s,msg);
  }catch{end();}
 });
 s.end=end;
 if(!room.exploreTimer){
  let due=Date.now()+50;
  function tick(){
  if(!sessions.size)return;
  const now=Date.now();
  // Absolute deadlines avoid accumulating timer jitter. Never burst after stalls.
  due=due+50<=now?now+50:due+50;
  room.exploreTimer=setTimeout(tick,due-now);
  for(const a of sessions.values())if(!a.paying&&now-a.seen>20000)a.end();
  for(const s of sessions.values()){
   if(s.game.day!==Math.floor(now/dayMs)){s.game.day=Math.floor(now/dayMs);s.game.daily=0;}
   if(!s.ready&&room.territory?.deadline<=now)s.end();
  }
  const active=[...sessions.values()].filter(s=>s.ready&&!s.paying);
  try{advanceRoom(room,active,now);}
  catch(error){console.error('Adventure room simulation',error);for(const s of active)s.end();return;}
  const frames=new Map(active.map(s=>[s,snapshot(s.game)]));
  for(const [key,a] of sessions){
   if(!frames.has(a))continue;
   try{
    const g=a.game;
    if(a.killer){
     const winner=a.killer;a.killer=null;
     const task=payDuel(room.env.DB,room.territory.id??=crypto.randomUUID(),winner,a,now).then(ok=>{
      if(ok)winner.game.earned=(winner.game.earned||0)+50;
      try{winner.ws.send(JSON.stringify({type:'prize',amount:ok?50:0}));}catch{}
     }).catch(()=>{console.error('Adventure duel credit failed');try{winner.ws.send('{"type":"prize","error":true}');}catch{}});
     room.state?.waitUntil?.(task);
    }
    if(g.state==='extracted'){
     a.paying=true;
     credit(room.env.DB,a.id,key,g.loot,now).then(paid=>a.ws.send(JSON.stringify({...frames.get(a),paid,
       state:'extracted',daily:paid?g.daily+1:2,loot:paid?g.loot:emptyLoot()})))
      .catch(()=>{try{a.ws.send('{"state":"error"}');}catch{}}).finally(a.end);
     continue;
    }
    const peers=[],combat=[];
    for(const b of sessions.values())if(b!==a&&b.ready&&b.game.state==='running'){
     const p=b.game.players[0];
     const hits=frames.get(b).events.filter(e=>e.type==='damage'&&e.target>0&&!e.peer);
     combat.push({id:b.id,skill:p.skill,action:p.action,profile:[p.hp,p.maxHp,b.game.level,p.attack,p.crit,!!a.group&&a.group===b.group,!!b.group],hits});
     peers.push([b.id,b.hero,b.name,+p.x.toFixed(2),+p.z.toFixed(2)]);
    }
    a.ws.send(JSON.stringify({...frames.get(a),group:!!a.group,ack:a.ack||0,consumedMs:(a.consumed||0)*1000/60,peers,combat,focus:g.players.map(m=>m.focus===a.id?null:m.focus)}));
    if(g.state!=='running')a.end();
   }catch{a.end();}
  }
  }
  room.exploreTimer=setTimeout(tick,50);
 }
 return new Response(null,{status:101,webSocket:client});
}
