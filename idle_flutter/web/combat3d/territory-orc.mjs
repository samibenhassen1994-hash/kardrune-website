export const orcType=4;
const home={x:11.95,z:-1.05};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const practice={hp:1450,single:72,area:51};
const liveStats={hp:2800,single:110,area:78};
const config={reach:2.7,areaReach:3.75,leash:7,speed:2.7};
export function createOrc(template,live=false){
 const stats=live?liveStats:practice;
 return {...structuredClone(template),...home,home:{...home},type:orcType,level:10,hp:stats.hp,maxHp:stats.hp,
  attack:stats.single,crit:0,state:'neutral',heading:-Math.PI/2,walking:false,contributors:new Set(),orcSwings:0};
}
export function provokeOrc(g,orc){
 if(orc.type!==orcType||orc.deadAt!=null)return;
 (orc.contributors??=new Set()).add(g.partyId||'practice');
}
export function orcTick(g,orc,index,party,clear=()=>true){
 if(!orc.hp){
  if(orc.deadAt!=null)return;
  orc.deadAt=g.time;orc.action=null;orc.walking=false;orc.state='dead';
  for(const s of party){
   if(s.state!=='running'||!s.players[0].hp||!orc.contributors.has(s.partyId||'practice')||s.loot.orcBoss)continue;
   s.loot.shards+=100;s.loot.red++;s.loot.orcBoss=true;s.kills++;
   s.emit('orcLoot',index,0,{shards:100,key:'red'});
  }
  return;
 }
 orc.walking=false;
 const alive=party.filter(s=>s.state==='running'&&s.players[0].hp);
 const action=orc.action;
 if(action){
  if(!action.done&&g.time>=action.impactAt){
   action.done=true;
   const area=action.kind==='orcArea',stats=g.liveBalance?liveStats:practice;
   for(const s of alive){
    const hero=s.players[0],id=s.partyId||'practice';
    if((area||id===action.victim)&&distance(orc,hero)<=(area?config.areaReach:config.reach)&&clear(g,orc,hero,0)){
     s.damage(index,0,area?stats.area:stats.single,{orcBoss:true,area});
    }
   }
  }
  if(g.time<action.endAt)return;
  orc.action=null;
 }
 const eligible=alive.filter(s=>orc.contributors.has(s.partyId||'practice')&&distance(orc.home,s.players[0])<=config.leash)
  .sort((a,b)=>distance(orc,a.players[0])-distance(orc,b.players[0]));
 const target=eligible.find(s=>(s.partyId||'practice')===orc.focus)||eligible[0];
 if(!target){
  orc.focus=null;
  if(!orc.contributors.size&&orc.state==='neutral')return;
  orc.state='return';
  if(distance(orc,orc.home)<.1){
   Object.assign(orc,orc.home,{state:'neutral',hp:orc.maxHp,orcSwings:0,dots:[]});orc.contributors.clear();return;
  }
 }else{
  orc.state='hunt';orc.focus=target.partyId||'practice';
 }
 const goal=target?.players[0]||orc.home;
 const d=distance(orc,goal);
 orc.heading=Math.atan2(goal.x-orc.x,goal.z-orc.z);
 if(target&&d<=config.reach&&clear(g,orc,goal,0)){
  const area=Boolean(orc.orcSwings++%2),impact=area?1.12:.52;
  orc.action={kind:area?'orcArea':'orcSingle',time:g.time,impactAt:g.time+impact,endAt:g.time+impact+(area?1.48:.63),victim:orc.focus,done:false};
  return;
 }
 if(d<.001)return;
 const step=Math.min(d,config.speed*.05);
 const to={x:orc.x+(goal.x-orc.x)*step/d,z:orc.z+(goal.z-orc.z)*step/d};
 // Don't chase inside the PvP circle; the boss is at its outer edge.
 if(target&&Math.hypot(to.x,to.z)<10.3)return;
 if(g.free(to.x,to.z)&&clear(g,orc,to)){Object.assign(orc,to);orc.walking=true;}
}
