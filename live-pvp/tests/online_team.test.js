import test from 'node:test';
import assert from 'node:assert/strict';
import {OnlineDuel} from '../src/online_duel.js';
const cards=['sam','lira','rhea','dren','tor','aria'].map(hero=>({id:hero+':1',hero,stage:1,attack:25,crit:0,skillId:'C1'}));
const make=()=>new OnlineDuel({team:true,matchId:'team',round:1,cards,now:0,random:()=>.7});
test('six real card stats, two teams, authoritative match completes',()=>{
 const d=make();assert.deepEqual(d.engine.players.map(p=>p.team),[0,0,0,1,1,1]);
 assert.ok(d.engine.players.every(p=>p.maxHp===240&&p.attack===25));
 d.advance(120000);assert.equal(d.engine.state,'finished');assert.ok([0,1,'draw'].includes(d.engine.winner));
});
test('team rejects every manual action except own-character skill',()=>{
 const d=make();
 for(const action of ['attack','guard','dodge'])for(const side of [0,1]){
  assert.equal(d.input(side,{matchId:'team',round:1,seq:1,action,actor:side*3},0),false);
 }
 assert.equal(d.input(0,{matchId:'team',round:1,seq:2,action:'skill',actor:3},0),false);
});
test('six-player checkpoint restores HP, teams and command sequence',()=>{
 const d=make();d.advance(2000);const s=d.checkpoint(),restored=OnlineDuel.restore(s);
 assert.deepEqual(restored.engine.players,d.engine.players);assert.equal(restored.team,true);
 restored.advance(120000);assert.equal(restored.engine.state,'finished');
});

test('official automatic attacks use card ATK and exact CRIT threshold',()=>{
 for(const [random,expected] of [[.149,140],[.15,70],[.99,70]]){
  const roster=cards.map(c=>({...c,id:c.hero+':2',stage:2,attack:70,crit:15,skillId:'N4'}));
  const d=new OnlineDuel({team:true,matchId:'damage',round:1,cards:roster,now:0,random:()=>random});
  d.advance(700);
  const hit=d.events.find(e=>e.type==='damage'&&e.actor===0);
  assert.ok(hit);assert.equal(hit.amount,expected);
  const target=d.engine.players[hit.target];
  const received=d.events.filter(e=>e.type==='damage'&&e.target===hit.target).reduce((sum,e)=>sum+e.amount,0);
  assert.equal(target.maxHp-target.hp,received);
 }
});

test('authoritative contribution totals survive restore and include support',()=>{
 const d=make();d.engine.damage(0,3,40,{critical:true});d.engine.heal(3,10);
 d.engine.emit('block',4,0,{amount:18});d.engine.activate(4,4,{manual:true});
 d.collect();const s=d.summary();assert.equal(s.players[0].damage,40);
 assert.equal(s.players[3].received,40);assert.equal(s.players[3].healing,10);
 assert.equal(s.players[4].absorbed,18);assert.equal(s.players[4].skills,1);
 assert.equal(s.players[0].criticals,1);
 assert.deepEqual(OnlineDuel.restore(d.checkpoint()).summary(),s);
 d.engine.damage(0,3,999);d.engine.emit('death',3,3);d.collect();
 assert.equal(d.summary().players[0].kills,1);
 const same=d.summary();d.collect();assert.deepEqual(d.summary(),same);
});

test('no automatic passive or bonus, manual activation once after initial attacks',()=>{
 const d=make();d.advance(2200);
 assert.equal(d.events.filter(e=>e.type==='skill').length,0);
 assert.equal(d.events.find(e=>e.type==='damage').amount,25);
 const msg={matchId:'team',round:1,seq:1,actor:0,action:'skill'};
 assert.ok(d.input(0,msg,2200));d.advance(6000);
 assert.equal(d.summary().players[0].skills,1);
 assert.ok(d.events.some(e=>e.type==='damage'&&e.actor===0&&e.amount===33));
 assert.equal(d.input(0,{...msg,seq:2},17000),false);
});
test('opponents are remapped for both views and change after KO',async()=>{
 const {OnlineReplica}=await import('../../idle_flutter/web/combat3d/online-replica.mjs');
 const d=make();d.engine.players[4].hp=0;
 for(const selfIndex of [0,1]){
  const view=new OnlineReplica({matchId:'team',round:1,selfIndex,team:true});
  assert.ok(view.accept(d.snapshot(selfIndex)));
  assert.equal(view.target(selfIndex?4:1),selfIndex?0:3);
  assert.equal(view.target(2),5);
 }
});

test('manual focus is saved, respects current swing and falls back on KO',()=>{
 const d=make();d.advance(200);
 const focus=(actor,target,seq)=>d.input(0,{matchId:'team',round:1,seq,actor,target,action:'target'},200);
 assert.equal(focus(3,5,1),false);
 assert.equal(focus(0,1,2),false);
 assert.equal(focus(0,6,3),false);
 assert.ok(focus(0,5,4));
 assert.equal(d.snapshot(0).players[0].opponent,3);
 assert.equal(d.snapshot(0).players[0].nextTarget,5);
 const restored=OnlineDuel.restore(d.checkpoint());
 restored.advance(4200);
 assert.equal(restored.engine.players[0].action.target,5);
 d.engine.players[5].hp=0;
 assert.equal(focus(0,5,5),false);
 assert.equal(d.engine.target(0),3);
});
test('second seat taps map to owned hero and opposing target',async()=>{
 const {OnlineReplica}=await import('../../idle_flutter/web/combat3d/online-replica.mjs');
 const d=make();let msg;
 const view=new OnlineReplica({matchId:'team',round:1,selfIndex:1,team:true,onInput:m=>msg=m});
 view.accept(d.snapshot(1));view.focus(1,5);
 assert.equal(msg.actor,4);assert.equal(msg.target,2);
 assert.ok(d.input(1,msg,0));view.accept(d.snapshot(1));
 assert.equal(view.players[1].nextTarget,5);
});

test('focus changes before, during and after swings never restart the four-second clock',()=>{
 for(const starter of [0,1]){
  const d=new OnlineDuel({team:true,matchId:'clock',round:1,cards,starter,now:0,random:()=>.9});
  let seq=0;
  for(const ms of [33,300,510,990,1234,4090,4101,4200,7200,7950]){
   d.advance(ms);
   const p=d.engine.players[0],before=[p.nextAuto,p.action?.impactAt,p.action?.endAt,p.cooldowns.skill];
   assert.ok(d.input(0,{matchId:'clock',round:1,seq:++seq,actor:0,action:'target',target:3+seq%3},ms));
   assert.deepEqual([p.nextAuto,p.action?.impactAt,p.action?.endAt,p.cooldowns.skill],before);
  }
  d.advance(12000);
  const hits=d.events.filter(e=>e.type==='action');
  assert.equal(hits[0].actor,starter*3);
  const totals=[0,0];
  for(let i=0;i<6;i++){
   const ticks=hits.filter(e=>e.actor===i).map(e=>e.tick);
   assert.equal(ticks.length,3);totals[Math.floor(i/3)]+=ticks[0];
   assert.equal(ticks[1]-ticks[0],240);assert.equal(ticks[2]-ticks[1],240);
  }
  assert.equal(totals[0],totals[1]);
 }
});
