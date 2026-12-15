import map from '../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};
import {Territory} from '../idle_flutter/web/combat3d/territory-engine.mjs';
import {advanceRoom} from './src/adventure.js';
import {think,populate,decide,remove,spawn} from './src/adventure-bots.js';
import {config} from './src/adventure-bot-config.js';
import {social} from './src/expedition.js';

export function simulate(seed,enabled,stress=0){
 let n=seed;
 const random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
 const rank=seed%3;
 const game=new Territory(map,{hero:'sam',skillId:'C1',stage:rank+1,hp:[240,340,430][rank],attack:[36,60,82][rank],crit:[5,9,17][rank]});
 game.rng=seed;
 const s={id:'player',uid:'player',name:'Player',ready:true,game,born:0,ai:{role:seed%5,rank,next:0,evaluate:0}};
 const room={random,explorers:new Map([[s.id,s]])};
 if(enabled){
  populate(room,map,0);
  while(room.explorers.size<stress)spawn(room,map,0);
  social(room,s,{type:'chat',text:'Hi'},1);
 }
 const out={survived:0,extracted:0,shards:0,botShards:0,level:0,pvp:0,botWins:0,playerWins:0,availability:0,alliances:0,invites:0,chat:0,seconds:0};
 let samples=0;
 for(let now=0;now<=600200;now+=50){
  if(enabled)think(room,map,now);
  const all=[...room.explorers.values()];
  if(s.invite)social(room,s,{type:'accept',id:s.invite.from},now);
  if(now>=s.ai.next){
   decide(room,s,all,now);s.ai.walking=!!(s.x||s.z);
   if(game.loot.shards>=35||game.remaining<40)s.ai.exiting=true;
  }
  advanceRoom(room,all,now);
  if(now%1000===0){samples++;out.availability+=game.players.slice(1).filter(p=>p.hp).length/10;}
  for(const a of all){
   if(a.nextInvite&&a.lastInvite!==a.nextInvite){out.invites++;a.lastInvite=a.nextInvite;}
   if(a.group)out.alliances=1;
   for(const e of a.game.drain())if(e.peer&&e.type==='damage')out.pvp=1;
   if(a.killer){
    if(a.killer.bot)out.botWins++;
    else {out.playerWins++;if(now>=config.minLife&&now-a.born>=config.minLife)out.botShards=config.reward;}
   }
   if(a.bot&&a.game.state!=='running')remove(room,a,now);
  }
  out.seconds=now/1000;
  if(game.state!=='running'||stress&&now>=10000)break;
 }
 out.chat=Math.max(0,(room.chat?.length||0)-1);
 out.extracted=Number(game.state==='extracted');
 out.survived=Number(game.players[0].hp>0);
 out.shards=out.botShards+out.extracted*game.loot.shards;
 out.level=game.level;
 out.availability/=samples;
 return out;
}
const count=Number(process.argv[2]||1000);
for(const enabled of [false,true]){
 const start=process.cpuUsage(),totals={};
 for(let i=1;i<=count;i++){
  const result=simulate(i+Number(process.argv[3]||0),enabled);
  for(const [k,v] of Object.entries(result))totals[k]=(totals[k]||0)+v;
 }
 const cpu=process.cpuUsage(start);
 console.log(JSON.stringify({enabled,count,msPerSecond:(cpu.user+cpu.system)/1000/totals.seconds,...Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,v/count]))}));
}
