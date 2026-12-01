import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {defaults,validateConfig,parseConfigs,cutinLayers} from '../idle_flutter/web/combat3d/presentation-config.mjs';
import {preparePresentation,translateEvent} from '../idle_flutter/web/combat3d/pvp-presentation-adapter.mjs';
const base=new URL('../idle_flutter/web/combat3d/',import.meta.url),r=JSON.parse(readFileSync(new URL('skill-registry.json',base)));
assert.equal(r.characters.length,15);assert(r.characters.every(h=>h.cutin&&existsSync(new URL(h.cutin,base))));assert.equal(defaults(r,'athena','D4').cutin,true);assert.equal(r.cards.length,33);assert.equal(r.skills.length,36);assert.equal(r.catalog.vfx.length,90);assert.equal(r.catalog.audio.length,102);
for(const c of r.cards){assert.equal(c.eligibleSkills.length,c.id.endsWith(':1')?30:c.id.endsWith(':2')?25:['sam','lira','rhea','dren','tor','aria','kael','neris','nyra'].includes(c.hero)?20:1);assert.equal(c.readyForPvP,false);}
for(const s of r.skills){const cfg=defaults(r,'zeus',s.id);assert.deepEqual(validateConfig(r,cfg),cfg);assert(r.catalog.vfx.some(v=>v.id===cfg.effect&&v.bundled));}
const cfg=defaults(r,'zeus','D1');for(const bad of [{rate:0},{volume:8},{impact:NaN},{effect:'../../other'},{energy:'missing'},{duration:.2}])assert.throws(()=>validateConfig(r,{...cfg,...bad}));
assert.throws(()=>parseConfigs(r,'{"__proto__":{}}'));assert.throws(()=>parseConfigs(r,JSON.stringify({version:1,configs:{'sam:1/D1':cfg}})));
assert.equal(cutinLayers('zeus',cfg).length,3);assert(cutinLayers('zeus',cfg).every(x=>x.at===0&&x.length<=.8));
for(const h of r.characters)if(h.model)assert(existsSync(new URL(h.model,base)));
const cards=[{id:'zeus:3',stage:3,attack:82,crit:12,skillId:'D1'},{id:'sam:1',stage:1,attack:36,crit:5,skillId:'C1'}];
const result={startHp:[430,240],maxHp:[430,240],log:[{eventId:1,kind:'hit',actor:0,source:0,target:1,damage:73,hp:167,skillId:null}]};
const payload={cards,ownedIds:cards.map(c=>c.id),result};
const p=preparePresentation(r,payload);assert.equal(p.fighters[0].attack,82);assert.equal(p.fighters[1].hp,240);assert.equal(p.events[0].damage,73);assert.equal(p.fighters[0].readyForPvP,false);
for(const change of [{ownedIds:[]},{cards:[{...cards[0],attack:undefined},cards[1]]},{cards:[{...cards[0],skillId:'C1'},cards[1]]},{cards:[{...cards[0],stage:1},cards[1]]},{result:{...result,startHp:undefined}}])assert.throws(()=>preparePresentation(r,{...payload,...change}));
const absent={id:'lira:1',stage:1,attack:37,crit:6,skillId:'C1'};assert.equal(preparePresentation(r,{...payload,cards:[absent,cards[1]],ownedIds:[absent.id,cards[1].id]}).fighters[0].model,'Lira.glb');
assert.equal(translateEvent({eventId:2,kind:'heal',source:1,target:1,heal:17,hp:100,skillId:'D6'}).amount,17);
assert.equal(translateEvent({eventId:3,kind:'skill',source:0,target:1,skillId:'D4'}).skillId,'D4');
assert.throws(()=>preparePresentation(r,{...payload,result:{...result,log:[...result.log,...result.log]}}));
assert.deepEqual(translateEvent({eventId:99,kind:'round_end',source:-1,target:-1,hp:[0,120],winner:1}).hp,[0,120]);
assert.equal(validateConfig(r,{...cfg,animation:'Cast7'},'athena').animation,'Cast7');
assert.throws(()=>validateConfig(r,{...cfg,animation:'Cast7'},'zeus'));
assert.throws(()=>parseConfigs(r,JSON.stringify({version:1,configs:{'zeus:3/D1':{...cfg,animation:'Cast7'}}})));
const legacy={...cfg};delete legacy.animation;assert.equal(parseConfigs(r,JSON.stringify({version:1,configs:{'zeus:3/D1':legacy}}))['zeus:3/D1'].animation,'');
assert.equal(parseConfigs(r,JSON.stringify({version:1,configs:{'athena:3/D4':{...cfg,animation:'Cast7'}}}))['athena:3/D4'].animation,'Cast7');
console.log('PASS original catalog, 33 stage eligibility sets, asset references, config validation, owned-card stats/event adapter, cinematic layers');
