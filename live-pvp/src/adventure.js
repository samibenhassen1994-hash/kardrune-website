import {spawnContest,beginContest,tickContest,contestFrame} from './adventure-contest.js';
import {config as policy} from './adventure-bot-config.js';
import {populate,remove,think,chooseDisplacedBot} from './adventure-bots.js';
import {Territory,sessionSeconds} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {interact,monstersTick,emptyLoot,usePotion} from '../../idle_flutter/web/combat3d/territory-session.mjs';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

import {social,duelStep} from './expedition.js';
import {settleExtraction} from './adventure-credit.js';
export {credit} from './adventure-credit.js';
const dayMs=86400000;
export function snapshot(g){
 const pendingDuel=g.state==='running'?(g.pendingDuel||0):0;
 const royal=g.state==='running'?(g.contestShards||0):0;
 const bonus=pendingDuel+royal;
 return {duels:g.duels,pendingDuel,kills:g.kills,remaining:g.remaining,exitTicks:g.exitTicks,daily:g.daily,time:g.time,level:g.level,xp:g.xp,required:g.required,loot:bonus?{...g.loot,shards:g.loot.shards+bonus,red:g.loot.red+(royal?1:0)}:g.loot,state:g.state,
  ...(g.state==='running'&&g.potions?{potions:g.potions}:{}),opening:g.opening?.start??null,opened:g.chests.map(c=>c.opened),events:g.drain(),
  players:g.players.map(p=>[+p.x.toFixed(3),+p.z.toFixed(3),p.hp,p.maxHp,p.action,p.heading,p.walking,p.state,...(p.type===4?[p.deadAt??null]:[])]),cooldown:g.players[0].cooldowns.skill,nextBasic:g.players[0].nextAuto};
}
export function input(s,msg){
 if(!s.ready||s.game.state!=='running')return;
 if(msg.type==='move'&&[msg.x,msg.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)){
  if(msg.seq!==undefined&&(!Number.isSafeInteger(msg.seq)||msg.seq<1||msg.seq<=(s.received||0)))return;
  s.received=msg.seq;
  (s.commands??=[]).push({x:msg.x,z:msg.z,moved:Date.now(),ack:msg.seq||0});
 }else if(msg.type==='skill'){if(s.game.partyId)s.game.wantsSkill=true;else s.game.useSkill();}
 else if(msg.type==='autoAttack')s.game.setAutoAttack(msg.enabled);
 else if(msg.type==='attack')s.wantsAttack=true;
 else if(msg.type==='open')interact(s.game);
 else if(msg.type==='potion')usePotion(s.game);
 else if(msg.type==='contestOpen')beginContest(s.contest,s,Date.now());
}
// The room owns the monsters and clock. Each participant owns their hero, loot and XP.
export function advanceRoom(room,active,now,contestRandom=Math.random){
 if(!active.length)return;
 const party=active.map(s=>s.game);
 const world=room.territory??={mobs:party[0].players.slice(1),tick:0,started:now,last:now,carry:0,deadline:now+sessionSeconds*1000};
 if(now<world.deadline)spawnContest(world,now,contestRandom);
 for(const s of active){
  s.contest=world.contest;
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
  tickContest(world,alive,now-world.carry*1000/60);
 }
}
export async function rewardDuel(db,room,winner,victim,now){
 if(winner.bot||!winner.uid||!winner.id||!victim.id||winner.id===victim.id
   ||!victim.bot&&(!victim.uid||victim.uid===winner.uid))return 0;
 // SQLite atomically chooses the next step from successful payouts in this run.
 // No separate read or in-memory counter, and no tracking on non-kill frames.
 const paid=await db.prepare(`INSERT INTO adventure_kill_rewards
  (victim_run,room,winner_run,winner,victim,created_at,pending,amount)
  VALUES(?,?,?,?,?,?,1,max(10,60-15*(SELECT count(*) FROM
   (SELECT 1 FROM adventure_kill_rewards WHERE winner_run=? LIMIT 4))))
  ON CONFLICT DO NOTHING RETURNING amount`)
  .bind(victim.id,room,winner.id,winner.uid,victim.bot?null:victim.uid,now,winner.id).first('amount');
 return paid??0;
}
const capacity=policy.capacity;
const humans=room=>[...room.explorers.values()].filter(s=>!s.bot).length;


// One coordinator serializes admission. No await between finding and taking a seat.
export function matchAdventure(lobby,request){
 const rooms=lobby.rooms??=new Set();
 const uid=request.headers.get('X-Player');
 let available;
 const now=Date.now();
 for(const room of rooms){
  if(room.explorers.has(uid))return new Response('Already playing',{status:409});
  if(room.territory?.deadline<=now||humans(room)>=capacity)continue;
  if(!available||humans(room)>humans(available))available=room;
 }
 const room=available??{env:lobby.env,state:lobby.state,onEmpty:()=>rooms.delete(room)};
 const result=joinAdventure(room,request);
 if(result.status===101)rooms.add(room);
 return result;
}

export function joinAdventure(room,request){
 const sessions=room.explorers??=new Map();
 const uid=request.headers.get('X-Player'),card=JSON.parse(request.headers.get('X-Card'));
 if(!uid||!card||sessions.has(uid)||humans(room)>=capacity)return new Response('Room unavailable',{status:409});
 const [client,ws]=Object.values(new WebSocketPair());
 const game=new Territory(map,card,{live:true});
 game.daily=card.daily||0;game.day=Math.floor(Date.now()/dayMs);
 const s={uid,born:Date.now(),game,ws,x:0,z:0,window:Date.now(),count:0,seen:Date.now(),id:crypto.randomUUID(),hero:card.hero,name:decodeURIComponent(request.headers.get('X-Name')).slice(0,22)};
 ws.accept();
 // Reservation and displacement are synchronous, before any other join can take the seat.
 if(sessions.size>=capacity){
  const displaced=chooseDisplacedBot(sessions);
  if(!displaced){try{ws.close(1000,'room full');}catch{}return new Response('Room unavailable',{status:409});}
  remove(room,displaced,s.born,{replace:false});
 }
 sessions.set(uid,s);
 if(sessions.size===1&&(room.env?.ADVENTURE_BOTS_ENABLED==='true'||policy.enabled&&room.env?.ADVENTURE_BOTS_ENABLED!=='false'))populate(room,map,s.born);
 function end(){
  if(sessions.get(uid)!==s)return;
  remove(room,s,Date.now());
  if(!humans(room)){
   sessions.clear();room.reply=null;room.names?.clear();room.greeting=null;
   room.replacements=[];room.nextSpawn=null;room.nextVoluntaryExit=null;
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
  for(const a of sessions.values())if(!a.bot&&!a.paying&&now-a.seen>20000)a.end();
  for(const s of sessions.values()){
   if(s.game.day!==Math.floor(now/dayMs)){s.game.day=Math.floor(now/dayMs);s.game.daily=0;}
   if(!s.ready&&room.territory?.deadline<=now)s.end();
  }
  if(room.greeting){
   try{think(room,map,now);}
   catch(error){
    console.error('Adventure AI disabled in this room',error);
    room.greeting=null;
    for(const b of sessions.values())if(b.bot)remove(room,b,now);
   }
  }
  const active=[...sessions.values()].filter(s=>s.ready&&!s.paying);
  if(!active.some(s=>!s.bot))return;
  try{advanceRoom(room,active,now);}
  catch(error){console.error('Adventure room simulation',error);for(const s of active)if(!s.bot)s.end();return;}
  const contest=contestFrame(room.territory,now);
  const frames=new Map(active.map(s=>[s,s.bot?{events:s.game.drain()}:{...snapshot(s.game),...(contest?{contest}: {})}]));
  // Queue kill writes before considering any extraction from this same tick.
  for(const a of frames.keys()){
   if(!a.killer||a.killer.bot)continue;
   const winner=a.killer;a.killer=null;
   const task=rewardDuel(room.env.DB,room.territory.id??=crypto.randomUUID(),winner,a,now).then(amount=>{
    if(winner.game.state==='running'){
     if(amount)winner.game.pendingDuel=(winner.game.pendingDuel||0)+amount;
     try{winner.ws.send(JSON.stringify({type:'prize',amount,pendingDuel:winner.game.pendingDuel||0}));}catch{}
    }
   }).catch(()=>{console.error('Adventure duel loot registration failed');
    if(winner.game.state==='running')try{winner.ws.send('{"type":"prize","error":true}');}catch{}
   });
   winner.duelQueue=winner.duelQueue?Promise.all([winner.duelQueue,task]).then(()=>{}):task;
   room.state?.waitUntil?.(task);
  }
  for(const a of frames.keys()){
   try{
    const g=a.game;
    if(a.bot){
     if(g.state!=='running')remove(room,a,now);
     continue;
    }
    if(g.state==='extracted'&&g.players[0].hp>0){
     a.paying=true;
     const finish=Promise.resolve(a.duelQueue).then(()=>settleExtraction(room.env.DB,a.id,a.uid,g.loot,!!a.duelQueue,now,g.contestShards||0))
      .then(({standard,duel,contestShards=0,contestRed=0})=>{
       const loot=standard?{...g.loot}:emptyLoot();loot.shards+=duel+contestShards;loot.red+=contestRed;
       a.ws.send(JSON.stringify({...frames.get(a),paid:standard||duel+contestShards>0,duelPaid:duel,pendingDuel:0,
        state:'extracted',daily:g.loot.shards===0?g.daily:standard?g.daily+1:2,loot}));
      }).catch(()=>{console.error('Adventure extraction confirmation failed');try{a.ws.send('{"state":"error"}');}catch{}}).finally(a.end);
     room.state?.waitUntil?.(finish);
     continue;
    }
    const peers=[],combat=[];
    for(const b of sessions.values())if(b!==a&&b.ready&&b.game.state==='running'){
     const p=b.game.players[0];
     const hits=frames.get(b).events.filter(e=>e.type==='damage'&&e.target>0&&!e.peer);
     combat.push({id:b.id,skill:p.skill,action:p.action,profile:[p.hp,p.maxHp,b.game.level,p.attack,p.crit,!!a.group&&a.group===b.group,!!b.group,!!b.bot],hits});
     peers.push([b.id,b.hero,b.name,+p.x.toFixed(2),+p.z.toFixed(2)]);
    }
    a.ws.send(JSON.stringify({...frames.get(a),group:!!a.group,ack:a.ack||0,consumedMs:(a.consumed||0)*1000/60,peers,combat,focus:g.players.map(m=>m.focus===a.id?null:m.focus)}));
    if(g.state!=='running')a.end();
   }catch{if(a.bot)remove(room,a,now);else a.end();}
  }
  }
  room.exploreTimer=setTimeout(tick,50);
 }
 return new Response(null,{status:101,webSocket:client});
}
