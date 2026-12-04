import {OnlineDuel} from '../live-pvp/src/online_duel.js';
import {SKILL_BY_ID,OLYMPUS_HEROES} from '../shared/skill_catalog.js';
const divine=Object.fromEntries(Object.entries(OLYMPUS_HEROES).map(([hero,d])=>[d.skillId,hero]));
const rows=[];
for(const skillId of Object.keys(SKILL_BY_ID)){
 const times=[];let wins=0,deadBeforeSkill=0;
 for(let seed=1;seed<=12;seed++){
  let rng=seed;const random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  const card=(id,hero='sam')=>{const stage=Math.min(3,'CNRELU'.indexOf(id[0])+1),level=seed%3;return {id:hero+':'+stage,hero,stage,attack:[[25,37,50],[40,57,75],[60,80,100]][stage-1][level],crit:[[0,4,8],[4,10,16],[8,16,25]][stage-1][level],skillId:id};};
  const hero=divine[skillId];const a=hero?{id:hero+':3',hero,stage:3,attack:[60,80,100][seed%3],crit:[8,16,25][seed%3],skillId}:card(skillId);
  const cards=[a,card('N4','lira'),card('U4','tor'),card('N2','sam'),card('N4','lira'),card('U4','tor')];
  const d=new OnlineDuel({team:true,matchId:'sim',round:1,cards,now:0,random});
  let checked=false;
  for(let now=100;d.engine.state==='running'&&now<=120000;now+=100){
   d.advance(now);d.botAction(0,1500,now);d.botAction(1,1500,now);
   if(!checked&&d.engine.time>=d.engine.config.initialCharge){checked=true;deadBeforeSkill+=d.engine.players.filter(p=>p.hp<=0).length;}
  }
  if(d.engine.state!=='finished'||d.engine.players.some(p=>!Number.isFinite(p.hp)||p.hp<0))throw Error(skillId);
  times.push(d.engine.time);wins+=d.engine.winner===0;
 }
 rows.push({skillId,min:Math.min(...times),mean:times.reduce((a,b)=>a+b)/times.length,max:Math.max(...times),wins,deadBeforeSkill});
}
console.log(JSON.stringify(rows));
