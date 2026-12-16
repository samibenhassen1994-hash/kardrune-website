import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Territory} from '../idle_flutter/web/combat3d/territory-engine.mjs';
import {input,snapshot} from '../live-pvp/src/adventure.js';
import {duelStep} from '../live-pvp/src/expedition.js';
const map=JSON.parse(readFileSync('idle_flutter/web/combat3d/kardrune-territorio-hq.json'));
function session(){
 const g=new Territory(map,{hero:'sam',stage:1,attack:65,hp:240,crit:0,skillId:'C1',orcBoss:true});
 const boss=g.players.at(-1),hero=g.players[0];
 Object.assign(hero,{x:boss.x+.8,z:boss.z});
 return {g,boss,hero};
}
test('Auto does not provoke the Orc; a manual swing does so without spending the skill',()=>{
 const {g,boss,hero}=session(),max=boss.hp;
 assert.equal(g.autoAttack,true);
 g.advance(.8);assert.equal(boss.hp,max);assert.equal(boss.state,'neutral');
 const skill=hero.cooldowns.skill;
 assert.equal(g.manualAttack(),true);g.advance(.62);
 assert.ok(boss.hp<max);assert.notEqual(boss.state,'neutral');
 assert.equal(hero.cooldowns.skill,skill);
 assert.equal(g.drain().filter(e=>e.type==='action'&&!e.actor).length,1);
});
test('Auto off: repeated clicks do not queue or bypass shared normal cadence',()=>{
 const {g,boss,hero}=session(),max=boss.hp;
 g.setAutoAttack(false);
 assert.ok(g.manualAttack());
 const next=hero.nextAuto;
 for(let i=0;i<20;i++)assert.equal(g.manualAttack(),false);
 g.advance(1.48);
 const hp=boss.hp;assert.ok(hp<max);
 assert.equal(g.manualAttack(),false);
 g.advance(1.1);assert.equal(boss.hp,hp,'no queued or automatic second swing');
 assert.ok(g.time>next&&g.manualAttack());
 g.advance(.62);assert.ok(boss.hp<hp);
});
test('live commands validate the toggle and consume a blocked click once, not as a queued swing',()=>{
 const {g,boss,hero}=session();g.partyId='hero';const s={ready:true,game:g,id:'hero'};
 input(s,{type:'autoAttack',enabled:'false'});assert.equal(g.autoAttack,true);
 input(s,{type:'autoAttack',enabled:false});assert.equal(g.autoAttack,false);
 input(s,{type:'attack',damage:999999});duelStep(s,[s]);
 assert.equal(hero.action.kind,'auto');assert.equal(snapshot(g).nextBasic,hero.nextAuto);
 input(s,{type:'attack'});duelStep(s,[s]);assert.equal(s.wantsAttack,false);
 for(let i=0;i<130;i++)duelStep(s,[s]);
 const hits=g.drain().filter(e=>e.type==='damage'&&!e.actor&&e.target===g.players.indexOf(boss));
 assert.equal(hits.length,1);assert.ok(boss.hp>0);
});
test('auto off stops standard attacks too; on resumes using the same cadence',()=>{
 const {g,hero}=session(),mob=g.players[1],max=mob.hp;Object.assign(hero,{x:mob.x+.9,z:mob.z});g.setAutoAttack(false);
 g.advance(.8);assert.equal(mob.hp,max);
 g.setAutoAttack(true);g.advance(.7);assert.ok(mob.hp<max);
 assert.equal(g.manualAttack(),false);
});
test('the Adventure HUD exposes a real attack, original skill, and two locked slots',()=>{
 const path='combat3d/territory.html';
 const html=readFileSync('idle_flutter/web/'+path,'utf8');
 assert.equal(readFileSync('idle/'+path,'utf8'),html,'deployed HUD mirrors source');
 assert.match(html,/<button\b[^>]*id="attack"[^>]*>\s*<svg[\s\S]+?<\/svg>\s*<span class="attack-timer"/);
 assert.equal([...html.matchAll(/<button\b[^>]*class="instant-slot"[^>]*\bdisabled\b/g)].length,2);
 assert.match(html,/<button\b[^>]*id="skill"[^>]*>\s*<span class="skill-caption"/);
 const ui=readFileSync('idle_flutter/web/combat3d/territory.mjs','utf8');
 assert.doesNotMatch(ui,/attackButton\.textContent|skill\.textContent/);
});
