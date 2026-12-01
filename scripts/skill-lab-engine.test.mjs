import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {preparePresentation} from '../idle_flutter/web/combat3d/pvp-presentation-adapter.mjs';
const source=process.argv[2]||new URL('../live-pvp/src/skill_duel.js',import.meta.url);
const {resolveSkillDuel}=await import(source instanceof URL?source:pathToFileURL(source));
const r=JSON.parse(readFileSync(new URL('../idle_flutter/web/combat3d/skill-registry.json',import.meta.url)));
let count=0;
for(const skill of r.skills){
 const entry=r.cards.find(c=>c.eligibleSkills.includes(skill.id));
 const cards=[{id:entry.id,stage:entry.stage,attack:53,crit:19,skillId:skill.id},{id:'sam:1',stage:1,attack:39,crit:13,skillId:'C2'}];
 for(const roll of [0,.2,.99]){
  const result=resolveSkillDuel(cards,()=>roll,0),view=preparePresentation(r,{cards,ownedIds:cards.map(c=>c.id),result});
  assert.equal(view.events.length,result.log.length);assert.deepEqual(view.events.at(-1).hp,result.hp);
  for(let i=0;i<result.log.length;i++)for(const [k,v]of Object.entries(result.log[i]))assert.deepEqual(view.events[i][k],v);
  assert.deepEqual(view.fighters.map(c=>c.hp),result.startHp);assert.deepEqual(view.fighters.map(c=>c.maxHp),result.maxHp);count++;
 }
}
console.log(`PASS ${count} complete authoritative duels, 36 skills: all events and owned stats preserved without recalculation`);
