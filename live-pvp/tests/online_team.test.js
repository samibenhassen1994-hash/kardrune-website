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
test('commands cannot control enemy characters and support defense',()=>{
 const d=make(),m={matchId:'team',round:1,seq:1,action:'guard',actor:3};
 assert.equal(d.input(0,m,0),false);assert.equal(d.input(1,m,0),true);
 assert.equal(d.input(0,{...m,actor:0},0),true);
 assert.equal(d.input(0,{...m,seq:2,actor:-1},0),false);
});
test('six-player checkpoint restores HP, teams and command sequence',()=>{
 const d=make();d.advance(2000);const s=d.checkpoint(),restored=OnlineDuel.restore(s);
 assert.deepEqual(restored.engine.players,d.engine.players);assert.equal(restored.team,true);
 restored.advance(120000);assert.equal(restored.engine.state,'finished');
});
