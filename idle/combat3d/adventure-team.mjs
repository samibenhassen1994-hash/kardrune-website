import {TEAM_SLOTS} from './team-selection.mjs';
import {compatible} from './realtime-engine.mjs';
const hp=[0,240,340,430];
export function adventureSelection(hash){
 const team=JSON.parse(decodeURIComponent(hash.slice(1)));
 if(!Array.isArray(team)||team.length!==3||new Set(team.map(c=>c.id)).size!==3)throw Error('Choose three cards in Adventure first');
 const cards=team.map(c=>{
  if(!hp[c.stage]||!compatible(c.hero,c.skillId)||!Number.isInteger(c.attack)||!Number.isInteger(c.crit)||c.attack<1||c.attack>300||c.crit<0||c.crit>25)throw Error('Invalid card');
  return {id:c.id,hero:c.hero,skill:c.skillId,hp:hp[c.stage],attack:c.attack,crit:c.crit};
 });
 const ids=[...cards.map(c=>({athena:'atena',hades:'ade'}[c.hero]||c.hero)),...Array(3).fill('goblin')];
 return {ids:Object.fromEntries(TEAM_SLOTS.map((s,i)=>[s,ids[i]])),skills:[...cards.map(c=>c.skill),...Array(3).fill('C1')],cards};
}
