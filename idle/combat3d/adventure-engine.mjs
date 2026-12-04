import {TeamBattle} from './team-engine.mjs';
import {compatible} from './realtime-engine.mjs';
export const LEVEL=Object.freeze({id:'1-1',name:'Goblin Lootrunner',hp:300,attack:12,crit:5,shards:25,duration:120});
export function createAdventure(team,timings=[],seed=2026){
 if(!Array.isArray(team)||team.length!==3||new Set(team.map(c=>c.id)).size!==3||team.some(c=>!compatible(c.hero,c.skill)))throw Error('Three distinct valid cards required');
 const enemies=Array.from({length:3},(_,i)=>({id:'goblin-'+i,hero:'goblin',skill:'C1',hp:LEVEL.hp,attack:LEVEL.attack,crit:LEVEL.crit}));
 return new AdventureBattle([...team,...enemies],{seed,duration:LEVEL.duration,officialTeam:true,autoDamage:1,autoInterval:4,initialCharge:2,cpu:false},timings);
}
class AdventureBattle extends TeamBattle{
 previewReward(){return this.state==='finished'&&this.players.slice(3).every(p=>p.hp<=0)&&this.players.slice(0,3).some(p=>p.hp>0)?LEVEL.shards:0;}
}
