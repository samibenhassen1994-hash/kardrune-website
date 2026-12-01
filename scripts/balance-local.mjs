import fs from 'node:fs';
import {RealtimeDuel} from '../idle_flutter/web/combat3d/realtime-engine.mjs';
import {resolveProfile} from '../idle_flutter/web/combat3d/skill-profiles.mjs';
import {BASIC_MOTIONS,PHYSICAL_HEROES} from '../idle_flutter/web/combat3d/basic-motions.mjs';
const base=new URL('../idle_flutter/web/combat3d/',import.meta.url),read=f=>JSON.parse(fs.readFileSync(new URL(f,base)));
const r=read('skill-registry.json'),p=read('approved-skill-profiles.json');r.motions=read('motion-catalog.json').clips;
const duration=id=>r.motions.find(m=>m.id===id).duration;
const ids={sam:'N2',nyra:'N2',neris:'N2',athena:'D4',poseidon:'D2',hades:'D3',apollo:'D6',ares:'D5',zeus:'D1'};
function timing(hero){const c=resolveProfile(r,p,hero,ids[hero]),phys=PHYSICAL_HEROES.has(hero),d=duration(phys?BASIC_MOTIONS.physical:BASIC_MOTIONS.magic)/1.75,crit=duration(phys?BASIC_MOTIONS.physical:BASIC_MOTIONS.magicCritical)/1.75;return {attack:{duration:d,impact:d*.45},criticalAttack:{duration:crit,impact:crit*.45},skill:{duration:Math.max(c.duration,c.motionId?duration(c.motionId)/c.rate:2),impact:c.impact}};}
const results=[];
for(const hero of Object.keys(ids).filter(h=>h!=='zeus')){const row={hero};for(const policy of ['auto','spam','timed']){let wins=0,draws=0;for(let seed=1;seed<=40;seed++){const d=new RealtimeDuel([{hero,skill:ids[hero]},{hero:'zeus',skill:'D1'}],{seed},[timing(hero),timing('zeus')]);d.start();let decision=0;while(d.state==='running'){if(d.time>=decision){decision=d.time+.1;const self=d.players[0],enemy=d.players[1],until=enemy.action&&!enemy.action.done?enemy.action.impactAt-d.time:100;
if(policy==='timed'&&until>=0&&until<=.15){if(!d.input(0,'dodge'))d.input(0,'guard');}
if(policy!=='auto'){const heal=['D6','N4'].includes(self.skill),defense=['D2','D4'].includes(self.skill),useSkill=policy==='spam'||(!heal||self.hp<self.maxHp*.75)&&(!defense||until<1.8);if(useSkill)d.request(0,'skill');d.request(0,'attack');}
}d.step();d.drain();}wins+=d.winner===0;draws+=d.winner==='draw';}row[policy]={wins,draws,total:40};}results.push(row);}
console.log(JSON.stringify(results,null,2));
