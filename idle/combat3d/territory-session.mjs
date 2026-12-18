import {orcTick,orcType} from './territory-orc.mjs?v=2';
// Only transient state. A new Territory always starts from the supplied card.
export const combatSpeed=3.6;
export const exitPoint={x:0,z:22,radius:1.55};
export const potionHealFraction=.25;
export function emptyLoot(){return {shards:0,green:0,blue:0,red:0};}
export const camps=[
 // x, z, species (wolf, slime, skeleton, goblin), level
 [-5,0,0,3],[5,-5,1,2],[0,13,2,6],[0,-16,3,1],
 [11,-17,0,2],[-12,-17,1,1],[-19,-1,3,3],[-15,7,2,5],[15,6,0,5],[19,-5,3,4]
];
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const criticalFactor=level=>1+.18*(level-1);
const heroHP=(base,level,live)=>Math.round(base*(1+(live ? .30 : .75)*(level-1)));
export const sessionAttackFactor=(level,live)=>1+(live ? .25 : .50)*(level-1);
// Order matches camps: wolf, slime, skeleton, goblin. No legacy multipliers.
const liveMobs=[
 {hp:300,attack:32,interval:1.3},
 {hp:220,attack:20,interval:2},
 {hp:380,attack:40,interval:1.8},
 {hp:260,attack:25,interval:1.6},
];
export function initSession(g,map){
 const [p,enemy]=g.players;
 g.duels=0;g.kills=0;g.loot=emptyLoot();g.potions=0;g.nextChestPotion=false;p.skillCooldown=60;g.level=1;g.xp=0;g.required=110;g.opening=null;
 g.base={hp:p.maxHp,attack:p.attack,crit:p.crit};
 g.chests=map.chestSpawnCandidates.map(({position:[x,,z]},i)=>({x,z,gold:i===1||i===2||i===3,opened:false}));
 for(const {x,z} of g.chests)g.boxes.push([x-.48,x+.48,z-.35,z+.35]);
 g.spawn=i=>{
  const [x,z,type,level]=camps[i-1],critScale=criticalFactor(level);
  const mob=g.liveBalance?liveMobs[type]:null,liveScale=1+.30*(level-1);
  const hp=Math.round(mob?mob.hp*liveScale:[166,135,205,148][type]*critScale*1.22);
  const attack=Math.round(mob?mob.attack*liveScale:[13,10,16,11][type]*critScale*1.32);
  return {...structuredClone(enemy),hp,maxHp:hp,attack,crit:Math.round(4*critScale),
   ...(mob?{attackInterval:mob.interval}:{}),
   x,z,type,level,home:{x,z},state:'patrol',trail:[],heading:0,walking:false,nextAuto:g.time+.6};
 };
 g.players=[p,...camps.map((_,i)=>g.spawn(i+1))];
}
export function award(g,xp){
 const p=g.players[0];
 if(g.level>=10)return;
 g.xp+=xp;g.emit('xp',0,0,{amount:xp});
 while(g.level<10&&g.xp>=g.required){
  g.xp-=g.required;g.level++;g.required+=45;if(g.level===10)g.xp=0;
  const live=g.liveBalance;
  const hp=heroHP(g.base.hp,g.level,live),gain=hp-heroHP(g.base.hp,g.level-1,live);
  p.maxHp+=gain;
  p.hp=Math.min(p.maxHp,p.hp+gain+Math.round(hp*(live ? .10 : .22)));
  p.attack=Math.round(g.base.attack*sessionAttackFactor(g.level,live));p.crit=Math.min(25,Math.round(g.base.crit*criticalFactor(g.level)));
  g.emit('level',0,0,{level:g.level,attack:p.attack,crit:p.crit});
 }
}
export function nearby(g){
 const p=g.players[0];
 return g.chests.find(c=>!c.opened&&dist(p,c)<=2.15&&clear(g,p,c,0,c));
}
export function clear(g,a,b,r=.36,ignore=null){
 const dx=b.x-a.x||1e-10,dz=b.z-a.z||1e-10;
 return !g.boxes.some(([l,h,s,t])=>{
  if(ignore&&ignore.x>=l&&ignore.x<=h&&ignore.z>=s&&ignore.z<=t)return false;
  const x=(l-r-a.x)/dx,y=(h+r-a.x)/dx,u=(s-r-a.z)/dz,v=(t+r-a.z)/dz;
  return Math.max(0,Math.min(x,y),Math.min(u,v))<=Math.min(1,Math.max(x,y),Math.max(u,v));
 });
}
export function interact(g){
 const p=g.players[0],chest=nearby(g);
 if(!p.hp||g.opening||!chest||g.target(0))return;
 g.opening={chest,x:p.x,z:p.z,start:g.time};
}
export function usePotion(g){
 const p=g.players[0];
 if(g.state!=='running'||!g.potions||p.hp<=0||p.hp>=p.maxHp)return false;
 g.potions--;
 g.heal(0,Math.max(1,p.maxHp*potionHealFraction));
 return true;
}
export function sessionTick(g){
 const p=g.players[0],a=g.opening;
 if(a){
  if(dist(p,a)>.18||g.target(0)||!p.hp)g.opening=null;
  else if(g.time-a.start>=2.5){
   a.chest.opened=true;
   const gold=a.chest.gold,roll=g.random();
   const key=gold?(roll<.01?'red':roll<.07?'blue':'green'):(roll<.02?'blue':'green');
   const shardRoll=g.liveBalance ? g.random() : .5;
   // Same mean as the fixed reward; key rarity is a separate roll.
   const tier=shardRoll<.2 ? -1 : shardRoll<.8 ? 0 : 1;
   const shards=gold ? 35+tier*10 : 15+tier*5;
   g.loot.shards+=shards;
   // Start with a key so even a one-chest run fits existing extraction rules.
   const extra=g.nextChestPotion?{potion:1}:{key};
   if(g.nextChestPotion)g.potions++;
   else g.loot[key]++;
   g.nextChestPotion=!g.nextChestPotion;g.opening=null;
   g.emit('chest',0,0,{index:g.chests.indexOf(a.chest),shards,...extra});
   award(g,a.chest.gold?70:35);
  }
 }
 if(!g.partyId)monstersTick(g);
}

// One AI pass per room tick. Keep a committed attack on its original victim.
export function monstersTick(g,party=[g]){
 for(let i=1;i<g.players.length;i++){
  const q=g.players[i];
  if(q.type===orcType){if(g.tick%3===0)orcTick(g,q,i,party,clear);continue;}
  if(!q.hp){
   if(!q.respawn){q.respawn=g.time+35;q.action=null;
    for(const member of party){
     if(member.players[0].hp&&(!member.partyId||q.contributors?.has(member.partyId))){member.kills++;award(member,45+10*q.level);}
    }
   }
   if(g.time>=q.respawn&&party.every(m=>dist(m.players[0],q.home)>5)){
    const fresh=g.spawn(i);
    for(const m of party)m.players[i]=fresh;
   }
   continue;
  }
  if(g.tick%3)continue;
  let p=g.players[0];
  if(g.partyId){
   const home=q.contestPost||q.home;
   const current=party.find(m=>m.partyId===q.focus);
   let next=current;
   if(!current||(!q.action&&(dist(q,current.players[0])>7.5||dist(home,current.players[0])>9||!clear(g,q,current.players[0],0)))){
    next=null;
    let nearest=6;
    for(const member of party){
     const hero=member.players[0],distance=dist(hero,q);
     if(distance<nearest&&dist(hero,home)<=9&&clear(g,q,hero,0)){
      nearest=distance;next=member;
     }
    }
   }
   if(!current&&q.action)q.action=null;
   q.focus=next?.partyId;
   if(next){
    p=next.players[0];
    q.state='hunt';
   }else if(q.state==='hunt')q.state='return';
  }
  const d=dist(q,p);
  q.walking=false;
  if(!g.partyId&&q.state==='patrol'&&d<6&&clear(g,q,p,0))q.state='hunt';
  if(!g.partyId&&q.state==='hunt'&&(d>7.5||dist(q.home,p)>9||!clear(g,q,p,0))){
   q.state='return';q.action=null;
  }
  if(q.action)continue;
  let goal,speed;
  if(q.state==='hunt'){
   if(d<1.38){q.heading=Math.atan2(p.x-q.x,p.z-q.z);continue;}
   goal=p;speed=combatSpeed;
  }else if(q.contestPost){
   goal=q.contestPost;speed=2.25;
   if(dist(q,goal)<.08)continue;
  }else if(q.state==='return'){
   // Retrace clear waypoints rather than cutting through walls on the way home.
   if(clear(g,q,q.home))q.trail.length=0;
   goal=q.trail.at(-1)||q.home;speed=2.55;
   if(dist(q,goal)<.02){
    if(q.trail.length)q.trail.pop();
    else {q.state='patrol';q.goal=null;q.hp=q.maxHp;q.contributors?.clear();q.dots=[];}
    continue;
   }
  }else{
   if(!q.goal||dist(q,q.goal)<.05){
    const angle=(q.phase=(q.phase??i)+2.4);
    q.goal={x:q.home.x+1.6*Math.cos(angle),z:q.home.z+1.6*Math.sin(angle)};
    if(!clear(g,q,q.goal)||!clear(g,q.home,q.goal)){q.goal=null;continue;}
   }
   goal=q.goal;speed=.76;
  }
  const step=Math.min(1,speed*.05/dist(q,goal));
  const next={x:q.x+(goal.x-q.x)*step,z:q.z+(goal.z-q.z)*step};
  if(!clear(g,q,next)){
   q.state='return';continue;
  }
  if(q.state==='hunt'&&!clear(g,q.trail.at(-1)||q.home,next))q.trail.push({x:q.x,z:q.z});
  q.heading=Math.atan2(goal.x-q.x,goal.z-q.z);
  q.x=next.x;q.z=next.z;q.walking=true;
 }
}
