import {config as c} from './adventure-bot-config.js';
import {generateBotDeck,botName} from './bot_policy.js';
import {social,active} from './expedition.js';
import {Territory,radius} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {award,clear,nearby,interact,exitPoint,camps,combatSpeed} from '../../idle_flutter/web/combat3d/territory-session.mjs';

const range=(r,[a,b])=>a+Math.floor(r()*(b-a+1));
const pick=(r,a)=>a[Math.floor(r()*a.length)];
function weighted(r,weights){
 let x=r();for(let i=0;i<weights.length;i++)if((x-=weights[i])<0)return i;
 return weights.length-1;
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const hero=s=>s.game.players[0];
const center=p=>Math.hypot(p.x,p.z)<=10;
const sites=camps.map(([x,z])=>({x,z}));
const greetings=[
 [/\b(ciao|salve|buongiorno)\b/i,['Ciao!','Ehilà!','Buona fortuna!']],
 [/\b(hi|hey|hello|hiya)\b/i,['Hi!','Hey there!','Good luck!']],
 [/\b(hola|buenas)\b/i,['¡Hola!','¡Buenas!','¡Suerte!']],
 [/\b(hallo|moin|servus)\b/i,['Hallo!','Moin!','Viel Glück!']],
 [/こんにちは|やあ/,['こんにちは！','やあ！','よろしく！']],
 [/안녕/,['안녕!','안녕하세요!','반가워요!']],
 [/你好|大家好|嗨/,['你好！','嗨！','大家好！']]
];
function scheduleGreeting(room,text,now){
 const responses=greetings.find(([pattern])=>pattern.test(text))?.[1];
 if(!responses||room.reply||now<(room.chatAfter||0))return;
 room.reply={responses,text:text.toLowerCase(),at:now+range(room.random,c.chatDelay)};
}
function reply(room,bots,now){
 const q=room.reply;
 if(!q||now<q.at)return;
 room.reply=null;
 const s=bots.find(b=>q.text.includes(b.name.split(' ')[0].toLowerCase()))||pick(room.random,bots);
 if(!s)return;
 const text=pick(room.random,q.responses.filter(x=>x!==room.lastReply));
 social(room,s,{type:'chat',text},now);
 room.lastReply=text;room.chatAfter=now+c.greetingGap;
}
export function cooperate(room,s,all,now){
 const r=room.random,a=s.ai;
 if(s.invite){
  const inv=s.invite;
  inv.at??=now+range(r,c.inviteDelay);
  if(now>=inv.at||now>=inv.until){
   if(r()<c.accept[a.role]*(a.exiting ? .25 : 1))social(room,s,{type:'accept',id:inv.from},now);
   s.invite=null;
  }
 }
 if(now<a.socialAt)return;
 a.socialAt=now+range(r,c.inviteInterval);
 if(s.group){
  if(r()<c.leaveChance)social(room,s,{type:'leave'},now);
 }else if(!s.invite&&r()<c.inviteChance){
  const other=pick(r,all.filter(b=>b!==s&&!b.group&&!b.invite&&now>=(b.quietUntil||0)&&dist(hero(s),hero(b))<c.vision));
  if(other){
   social(room,s,{type:'invite',id:other.id},now);
   other.quietUntil=now+c.inviteInterval[1];
  }
 }
}

// Static one-metre walkability grid. Cache routes for stationary objectives.
let grid;
function waypoint(g,a,p,target){
 if(clear(g,p,target,.32))return target;
 if(a.path&&dist(a.goal,target)<1){
  while(a.path.length&&dist(p,a.path[0])<.65)a.path.shift();
  if(a.path.length&&clear(g,p,a.path[0],.31))return a.path[0];
 }
 if(!grid){
  grid=Array.from({length:61*61},(_,i)=>({x:i%61-30,z:Math.floor(i/61)-30}));
  for(const n of grid)n.free=g.free(n.x,n.z);
 }
 const start=Math.round(p.x)+30+(Math.round(p.z)+30)*61;
 const queue=[start],prev=new Int16Array(grid.length).fill(-1);
 prev[start]=start;
 let best=start,d=Infinity;
 for(let i=0;i<queue.length;i++){
  const k=queue[i],node=grid[k],delta=dist(node,target);
  if(delta<d){best=k;d=delta;if(d<1.1)break;}
  for(const j of [k+1,k-1,k+61,k-61]){
   if(prev[j]!==-1||!grid[j]?.free||Math.abs(grid[j].x-node.x)>1)continue;
   prev[j]=k;queue.push(j);
  }
 }
 const path=[];
 for(let k=best;k!==start;k=prev[k])path.push(grid[k]);
 a.goal={x:target.x,z:target.z};a.path=path.reverse();
 return a.path[0]||target;
}
export function decide(room,s,all,now){
 const r=room.random,g=s.game,a=s.ai,p=hero(s),hp=p.hp/p.maxHp;
 const previous=a.target;
 a.target=null;
 const dt=range(r,c.think[a.rank]);
 a.next=now+dt;s.moved=now;s.x=s.z=0;
 const walk=(state,to,stop=0)=>{
  a.state=state;
  if(dist(p,to)<=stop)return;
  const q=waypoint(g,a,p,to),scale=Math.max(.01,dist(p,q),combatSpeed*dt/1000);
  s.x=(q.x-p.x)/scale;s.z=(q.z-p.z)/scale;
 };
 if(g.opening){a.state='opening';return;}
 if(a.last&&dist(p,a.last)<.08&&a.walking){
  a.path=null;a.destination=null;
  const angle=r()*Math.PI*2;
  s.x=Math.cos(angle);s.z=Math.sin(angle);a.walking=false;a.state='reposition';return;
 }
 a.last={x:p.x,z:p.z};
 const visible=q=>dist(p,q)<=c.vision&&clear(g,p,q,0);
 const friend=all.find(b=>b!==s&&b.group&&s.group===b.group&&visible(hero(b)));
 let foe,score=Infinity;
 for(const b of all){
  if(b===s||s.group&&b.group===s.group||!center(hero(b))||!visible(hero(b)))continue;
  const q=hero(b),v=dist(p,q)+a.rank*q.hp/q.maxHp;
  if(v<score){score=v;foe=b;}
 }
 const mobs=g.players.slice(1).filter(q=>q.hp&&visible(q)).sort((u,v)=>dist(p,u)-dist(p,v));
 const enemy=foe&&center(p)&&dist(p,hero(foe))<=radius?hero(foe):mobs[0];
 const danger=enemy&&dist(p,enemy)<4;
 if(g.loot.shards&&!a.exiting&&(hp<c.retreat[a.role]||g.remaining<35||
   now>=a.evaluate&&r()<c.extract[a.role]*Math.min(1,g.loot.shards/40)))a.exiting=true;
 if(now>=a.evaluate)a.evaluate=now+12000;
 if(danger&&dist(p,enemy)<=radius&&g.canQueue(0,'skill')&&
    (enemy.hp>p.attack||hp<.55||enemy===heroOrNull(foe)))g.wantsSkill=true;
 if(danger&&(hp<c.retreat[a.role]||enemy.hp*enemy.attack>p.hp*p.attack*(1.9-.18*a.rank))){
  const dx=p.x-enemy.x,dz=p.z-enemy.z;
  return walk('flee',{x:p.x+dx*2,z:p.z+dz*2});
 }
 if(danger&&dist(p,enemy)<=radius)return walk(g.wantsSkill?'skill':enemy===heroOrNull(foe)?'pvp':'pve',enemy,1.35);
 if(a.exiting)return walk('extract',exitPoint,1.1);
 if(nearby(g)){interact(g);a.state='opening';return;}
 // A short commitment lets nearby rivals close the distance without chasing outside PvP.
 if(s.bot&&foe?.bot&&center(p)&&!danger&&hp>.55&&
    hero(foe).hp*hero(foe).attack<=p.hp*p.attack*1.35&&
    !all.some(b=>b!==s&&b.ai?.target===foe.id)&&
    (previous===foe.id&&now<a.duelUntil||r()<c.duelChance)){
  if(previous!==foe.id||!(now<a.duelUntil))a.duelUntil=now+c.duelMs;
  a.target=foe.id;
  return walk('pvp',hero(foe),1.25);
 }
 if(foe&&hero(foe).hp*hero(foe).attack<p.hp*p.attack*1.35&&
    !all.some(b=>b!==s&&b.ai?.target===foe.id)&&r()<c.aggression[a.role]){
  a.target=foe.id;return walk('pvp',hero(foe),1.25);
 }
 a.target=null;
 if(friend&&dist(p,hero(friend))>3&&(!danger||friend.game.target(0)))return walk('party',hero(friend),2);
 const chest=g.chests.find(q=>!q.opened&&dist(p,q)<7&&clear(g,p,q,0,q));
 if(chest&&(!danger||a.role===1))return walk('chest',chest,1);
 if(mobs[0]&&mobs[0].level<=g.level+2&&
    (mobs[0].focus===s.id||!mobs[0].focus||friend?.id===mobs[0].focus)&&
    (danger||a.role===0||friend))return walk('pve',mobs[0],1.3);
 if(!a.destination||dist(p,a.destination)<1.6||now>a.until){
  const goals=a.role===3&&r()<.55?[{x:0,z:0}]:a.role===0&&r()<.6?sites:g.chests.filter(q=>!q.opened);
  a.destination=pick(r,goals.length?goals:sites);a.until=now+range(r,[6000,14000]);
  if(r()<.14){a.state='idle';return;}
 }
 walk('explore',a.destination);
}
function heroOrNull(s){return s&&hero(s);}

export function spawn(room,map,now){
 const r=room.random,all=[...room.explorers.values()];
 if(!all.some(s=>!s.bot)||all.length>=12)return;
 const rank=weighted(r,c.difficulty),role=weighted(r,c.weights);
 const card=generateBotDeck(c.points[rank],r)[0];
 const game=new Territory(map,{...card,hp:[0,240,340,430][card.stage]},{live:true});
 game.rng=Math.floor(r()*4294967296);
 const p=game.players[0];
 let pos;
 for(let i=0;i<80;i++){
  const x=r()*40-20,z=r()*39-20;
  if(game.free(x,z)&&all.every(s=>dist(hero(s),{x,z})>(s.bot?4:c.spawnDistance))&&dist({x,z},exitPoint)>6){pos={x,z};break;}
 }
 if(!pos)return;
 Object.assign(p,pos);
 const level=range(r,c.level);
 while(game.level<level)award(game,game.required);
 game.drain();
 const id=crypto.randomUUID();
 let name;
 do{name=botName(280+Math.floor(r()*3800)+room.serial++);}while(room.names.has(name)||all.some(s=>s.name.toLowerCase()===name.toLowerCase()));
 room.names.add(name);
 const bot={bot:true,ready:true,id,name,hero:card.hero,game,born:now,x:0,z:0,
  ai:{rank,role,next:now+range(r,c.think[rank]),evaluate:now,socialAt:now+range(r,c.inviteInterval)}};
 room.explorers.set(id,bot);
 return bot;
}
export function remove(room,b,now){
 room.explorers.delete(b.uid??b.id);
 for(const s of room.explorers.values()){
  if(s.invite?.from===b.id)s.invite=null;
  if(s.ai?.target===b.id)s.ai.target=null;
  const p=hero(s);
  if(p.action?.peer===b.id)p.action=null;
  p.dots=p.dots.filter(d=>d.duelist!==b.id);
 }
 for(const m of room.territory?.mobs||[]){
  m.contributors?.delete(b.id);
  if(m.focus===b.id){m.focus=null;m.action=null;}
 }
 const rest=[...room.explorers.values()].filter(s=>s.group&&s.group===b.group);
 if(rest.length===1)rest[0].group=null;
 if(b.bot)room.nextSpawn=now+range(room.random,c.replace);
}
export function populate(room,map,now){
 room.random??=Math.random;
 room.names=new Set();room.serial=0;
 room.target=range(room.random,c.target);
 room.greeting=(text,time)=>scheduleGreeting(room,text,time);
 for(let i=range(room.random,c.initial);i>0;i--)spawn(room,map,now);
 room.nextSpawn=now+range(room.random,c.join);
}
export function think(room,map,now){
 const all=[...room.explorers.values()].filter(active);
 if(!all.some(s=>!s.bot))return;
 if(now>=room.nextSpawn&&all.length<room.target){
  spawn(room,map,now);room.nextSpawn=now+range(room.random,c.join);
 }
 const bots=all.filter(s=>s.bot);
 reply(room,bots,now);
 for(const s of bots){
  cooperate(room,s,all,now);
  if(now>=s.ai.next){
   decide(room,s,all,now);
   s.ai.walking=!!(s.x||s.z);
  }
 }
}
