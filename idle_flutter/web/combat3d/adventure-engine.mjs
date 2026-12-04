import {RealtimeDuel,compatible,ACTIVE} from './realtime-engine.mjs';

// Preview only: these rewards must never be submitted to the real wallet.
export const LEVEL=Object.freeze({id:'1-1',name:'Goblin Lootrunner',hp:180,attack:12,crit:5,shards:25,duration:90});
export function createAdventure(hero,seed=2026){
  if(!compatible(hero.hero,hero.skill))throw Error('Invalid hero skill');
  return new AdventureBattle([hero,{hero:'goblin',skill:'C1',hp:LEVEL.hp,attack:LEVEL.attack,crit:LEVEL.crit}],{
    seed,duration:LEVEL.duration,autoInterval:2.4,autoDamage:1,skillDamage:1,
    initialCharge:5,skillCooldown:10,cpu:false
  });
}
class AdventureBattle extends RealtimeDuel {
  range(i){return i===1?2.8:super.range(i);}
  requestSkill(){return ACTIVE.has(this.players[0].skill)&&this.request(0,'skill');}
  // The monster uses the same automatic combat clock but never player controls.
  previewReward(){return this.state==='finished'&&this.players[1].hp===0&&this.players[0].hp>0?LEVEL.shards:0;}
}
