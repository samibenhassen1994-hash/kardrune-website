import {beginContest} from './adventure-contest.js';
import {config as c} from './adventure-bot-config.js';
import {generateBotDeck,botName} from './bot_policy.js';
import {social,active} from './expedition.js';
import {orcType} from '../../idle_flutter/web/combat3d/territory-orc.mjs';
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
const sites=camps.map(([x,z,,level])=>({x,z,level}));

// Use the very same rule for navigating and for every automatic/manual hit or skill.
function preyTier(g,p,m){
 if(m.type===orcType)return Infinity;
 const delta=m.level-g.level;
 if(delta===0)return 0;
 if(delta<0)return 1;
 return delta===1&&p.hp>=p.maxHp*.7&&m.hp*m.attack<=p.hp*p.attack*1.5?2:Infinity;
}
class BotTerritory extends Territory{
 target(i){
  if(i||this.rival)return super.target(i);
  const p=this.players[0];
  let tier=Infinity,best=radius*radius,index=0;
  for(let j=1;j<this.players.length;j++){
   const m=this.players[j];
   if(!m.hp)continue;
   const d=(m.x-p.x)**2+(m.z-p.z)**2;
   if(d>radius*radius)continue;
   const rank=preyTier(this,p,m);
   if(rank===Infinity||rank>tier||rank===tier&&d>=best||!this.reachable(j))continue;
   tier=rank;best=d;index=j;
  }
  return index;
 }
}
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
 if(g.opening||room.territory?.contest?.opener===s.id){a.state='opening';return;}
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
  if(b===s||s.group&&b.group===s.group||!center(hero(b))||!visible(hero(b))||!active(b))continue;
  const q=hero(b),v=dist(p,q)+a.rank*q.hp/q.maxHp;
  if(v<score){score=v;foe=b;}
 }
 let prey,approach,threat,rank=Infinity,approachRank=Infinity,preyD=Infinity,approachD=Infinity,threatD=Infinity;
 for(let i=1;i<g.players.length;i++){
  const m=g.players[i],d=dist(p,m);
  if(!m.hp||d>c.vision)continue;
  const tier=preyTier(g,p,m);
  if(tier===Infinity){
   const aggro=m.type===orcType?m.state!=='neutral'&&d<=4.5:
    m.focus===s.id&&d<=7.5||!center(p)&&!m.focus&&d<=6.5&&dist(p,m.home)<=9;
   if(aggro&&d<threatD&&clear(g,p,m,0)){threat=m;threatD=d;}
   continue;
  }
  const inRange=d<=radius&&(tier<rank||tier===rank&&d<preyD);
  const canApproach=(!m.focus||m.focus===s.id||m.focus===friend?.id)&&
   (tier<approachRank||tier===approachRank&&d<approachD);
  if((inRange||canApproach)&&clear(g,p,m,0)){
   if(inRange){prey=m;rank=tier;preyD=d;}
   if(canApproach){approach=m;approachRank=tier;approachD=d;}
  }
 }
 const duel=foe&&center(p)&&dist(p,hero(foe))<=radius;
 const enemy=duel?hero(foe):prey??approach;
 const danger=enemy&&dist(p,enemy)<4;
 const flee=(m)=>{
  const dx=p.x-m.x,dz=p.z-m.z;
  return walk('flee',{x:p.x+2*(dx||(!dz?1:0)),z:p.z+2*dz});
 };
 if(!a.exiting){
  const severe=(danger||threat?.focus===s.id&&threatD<4)&&hp<=c.criticalExitHp;
  const oldEnough=now-s.born>=c.stayMin;
  const planned=Math.min(a.leaveAt,(room.territory?.deadline??Infinity)-a.exitLead);
  const leaving=all.filter(b=>b.bot&&b.ai.exiting).length;
  if(severe)a.exiting=true;
  else if(oldEnough&&g.loot.shards&&now>=(room.nextVoluntaryExit??0)&&
    all.length-leaving>Math.max(c.minimum,(room.target??c.minimum)-2)&&
    (now>=planned||now>=a.evaluate&&r()<c.earlyExtractScale*c.extract[a.role]*Math.min(1,g.loot.shards/40))){
   a.exiting=true;
   room.nextVoluntaryExit=now+range(r,c.exitGap);
  }
 }
 if(now>=a.evaluate)a.evaluate=now+12000;
 if(threat&&!duel){
  a.destination=null;
  return flee(threat);
 }
 if(danger&&dist(p,enemy)<=radius&&g.canQueue(0,'skill')&&
    (enemy.hp>p.attack||hp<.55||enemy===heroOrNull(foe)))g.wantsSkill=true;
 if(danger&&(hp<(duel?c.retreat[a.role]:Math.max(.4,c.retreat[a.role]))||
    enemy.hp*enemy.attack>p.hp*p.attack*(1.9-.18*a.rank)))return flee(enemy);
 if(danger&&dist(p,enemy)<=radius){
  if(duel&&previous===foe.id&&now<a.duelUntil)a.target=foe.id;
  return walk(g.wantsSkill?'skill':duel?'pvp':'pve',enemy,1.35);
 }
 if(a.exiting)return walk('extract',exitPoint,1.1);
 const contest=room.territory?.contest;
 if(contest&&contest.state!=='claimed'&&hp>.35){
  if(contest.state==='available'&&beginContest(contest,s,now)){a.state='opening';return;}
  const rival=all.find(b=>b.id===contest.opener&&active(b)&&!(s.group&&b.group===s.group));
  if(rival&&center(p)&&dist(p,hero(rival))<8){
   a.target=rival.id;
   return walk('pvp',hero(rival),1.25);
  }
  return walk('chest',contest,1.6);
 }
 if(nearby(g)){interact(g);a.state='opening';return;}
 // Pursuit is deliberate and bounded; defending against a nearby foe is unchanged.
 if(foe&&center(p)&&!danger&&hp>.55){
  const q=hero(foe);
  const isolated=(!q.action?.peer||q.action.peer===s.id)&&
   !all.some(b=>b!==s&&b!==foe&&active(b)&&
    (b.ai?.target===foe.id||hero(b).action?.peer===foe.id||dist(hero(b),q)<c.duelSpace));
  if(isolated&&q.hp*q.attack<=p.hp*p.attack*1.35&&
    (previous===foe.id&&now<a.duelUntil||now>=(a.duelRetryAt??0)&&r()<c.aggression[a.role])){
   if(previous!==foe.id||now>=a.duelUntil){
    a.duelUntil=now+c.duelMs;
    a.duelRetryAt=a.duelUntil+c.duelBreather;
   }
   a.target=foe.id;
   return walk('pvp',q,1.25);
  }
 }
 if(friend&&dist(p,hero(friend))>3&&(!danger||friend.game.target(0)))return walk('party',hero(friend),2);
 const chest=g.chests.find(q=>!q.opened&&dist(p,q)<7&&clear(g,p,q,0,q));
 if(chest&&(!danger||a.role===1))return walk('chest',chest,1);
 if(approach&&(danger||a.role===0||friend))return walk('pve',approach,1.3);
 if(!a.destination||dist(p,a.destination)<1.6||now>a.until){
  const campsAtLevel=sites.filter(site=>site.level<=g.level);
  const goals=a.role===3&&r()<.55?[{x:0,z:0}]:a.role===0&&r()<.6?campsAtLevel:g.chests.filter(q=>!q.opened);
  a.destination=pick(r,goals.length?goals:campsAtLevel);a.until=now+range(r,[6000,14000]);
  if(r()<.14){a.state='idle';return;}
 }
 walk('explore',a.destination);
}
function heroOrNull(s){return s&&hero(s);}

export function spawn(room,map,now){
 const r=room.random,all=[...room.explorers.values()];
 if(!all.some(s=>!s.bot)||all.length>=c.capacity||room.territory?.deadline<=now)return;
 const rank=weighted(r,c.difficulty),role=weighted(r,c.weights);
 const card=generateBotDeck(c.points[rank],r)[0];
 const game=new BotTerritory(map,{...card,hp:[0,240,340,430][card.stage]},{live:true});
 game.rng=Math.floor(r()*4294967296);
 const p=game.players[0];
 let pos;
 const safe=(p)=>dist(p,exitPoint)>6&&game.free(p.x,p.z)&&all.every(s=>dist(hero(s),p)>(s.bot?4:c.spawnDistance));
 for(let i=0;i<80;i++){
  const candidate={x:r()*40-20,z:r()*39-20};
  if(safe(candidate)){pos=candidate;break;}
 }
 // Bounded fallback if crowd geometry or repeated random samples block the normal placement.
 if(!pos){
  for(let i=0;i<121;i++){
   const k=(i+(room.serial||0)*17)%121,candidate={x:(k%11)*4-20,z:Math.floor(k/11)*3.9-20};
   if(safe(candidate)){pos=candidate;break;}
  }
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
  ai:{rank,role,next:now+range(r,c.think[rank]),evaluate:now,socialAt:now+range(r,c.inviteInterval),
   leaveAt:now+range(r,c.stay),exitLead:range(r,c.exitLead)}};
 room.explorers.set(id,bot);
 return bot;
}
// A human may only displace a bot. Avoid visible, grouped, or engaged bots first.
export function chooseDisplacedBot(sessions){
 const all=[...sessions.values()],people=all.filter(s=>!s.bot&&active(s));
 const compare=(a,b)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];return 0;};
 let best,preferred;
 for(const b of all){
  if(!b.bot)continue;
  const p=hero(b);let near=Infinity,visible=false,withHuman=false,fightsHuman=false;
  for(const s of people){
   const h=hero(s),d=dist(p,h);
   near=Math.min(near,d);
   if(d<26&&!visible)visible=clear(s.game,h,p,0);
   withHuman||=!!b.group&&s.group===b.group;
   fightsHuman||=p.action?.peer===s.id||h.action?.peer===b.id||(b.ai?.target===s.id&&d<=radius);
  }
  const inCombat=!!p.action||['pvp','pve','skill','flee'].includes(b.ai?.state);
  const idle=!inCombat&&!b.game.opening&&(b.ai?.state==='idle'||!b.ai?.state&&!b.x&&!b.z);
  const exiting=!!b.ai?.exiting||!!b.game.exitTicks;
  const score=[Number(visible||withHuman||fightsHuman),Number(withHuman||fightsHuman),
   Number(!idle),Number(!exiting),Number(near<12),Number(inCombat),-near];
  if(!best||compare(score,preferred)<0){best=b;preferred=score;}
 }
 return best;
}
export function remove(room,b,now,{replace=true}={}){
 if(!room.explorers.delete(b.uid??b.id))return;
 for(const s of room.explorers.values()){
  if(s.invite?.from===b.id)s.invite=null;
  if(s.ai?.target===b.id){s.ai.target=null;s.ai.duelUntil=null;}
  if(s.killer===b)s.killer=null;
  if(s.game.rival===b.id)s.game.rival=null;
  if(s.game.defeatedBy===b.id)s.game.defeatedBy=null;
  if(s.game.dotSources)s.game.dotSources=s.game.dotSources.filter(id=>id!==b.id);
  const p=hero(s);
  if(p.action?.peer===b.id)p.action=null;
  p.dots=p.dots.filter(d=>d.duelist!==b.id);
 }
 for(const m of room.territory?.mobs||[]){
  m.contributors?.delete(b.id);
  if(m.focus===b.id){m.focus=null;m.action=null;}
  else if(m.action?.victim===b.id)m.action=null;
 }
 const rest=[...room.explorers.values()].filter(s=>s.group&&s.group===b.group);
 if(rest.length===1)rest[0].group=null;
 if(room.greeting&&replace&&room.territory?.deadline!==undefined&&room.territory.deadline<=now)return;
 if(room.greeting&&replace&&[...room.explorers.values()].some(s=>!s.bot)){
  if(b.bot){
   const [min,max]=c.replace;
   const pending=room.replacements??=[];
   // Each removal owns a deadline. Later removals never push an earlier one back.
   pending.push(now+range(room.random,[min,max-(c.capacity-1)*c.arrivalGap]));
   pending.sort((a,b)=>a-b);
  }else if(room.explorers.size<room.target){
   room.nextSpawn??=now+range(room.random,c.join);
  }
 }
}
export function populate(room,map,now){
 room.random??=Math.random;
 room.names=new Set();room.serial=0;room.replacements=[];
 room.target=range(room.random,c.target);
 room.greeting=(text,time)=>scheduleGreeting(room,text,time);
 for(let i=range(room.random,c.initial);i>0;i--)spawn(room,map,now);
 room.lastArrival=now;
 room.nextSpawn=now+range(room.random,c.join);
}
export function think(room,map,now){
 if(room.territory?.deadline<=now)return;
 const all=[];
 let total=0,readyHumans=0;
 for(const s of room.explorers.values()){
  const playing=active(s);
  if(!s.bot||playing)total++;
  if(playing){all.push(s);if(!s.bot)readyHumans++;}
 }
 if(!readyHumans)return;
 const replacements=room.replacements??=[];
 // Restore the floor first; only the additional seats are deliberately staggered.
 // The existing simulation tick will remove defeated bots and settle legitimate wins.
 let restored=false;
 while(total<c.minimum){
  const s=spawn(room,map,now);
  if(!s)break;
  total++;all.push(s);replacements.shift();room.lastArrival=now;restored=true;
 }
 if(total>=room.target){
  replacements.length=0;room.nextSpawn=null;
 }else{
  if(restored||room.nextSpawn==null)room.nextSpawn=now+range(room.random,c.join);
  // A queued replacement keeps its own deadline; an older normal timer cannot
  // consume it prematurely or restart the replacement window.
  if(now>=(replacements[0]??room.nextSpawn)&&now-room.lastArrival>=c.arrivalGap){
   const s=spawn(room,map,now);
   if(s){all.push(s);room.lastArrival=now;replacements.shift();room.nextSpawn=now+range(room.random,c.join);}
   else room.lastArrival=now; // Retry a blocked placement without a busy loop.
  }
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
