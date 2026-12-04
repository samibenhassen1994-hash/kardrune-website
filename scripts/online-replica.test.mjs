import test from 'node:test';
import assert from 'node:assert/strict';
import {OnlineReplica} from '../idle_flutter/web/combat3d/online-replica.mjs';
const snapshot=()=>({type:'combat_state',protocol:2,matchId:'m',round:1,selfIndex:1,serverTime:1000,time:1,state:'running',winner:null,ack:3,cards:[{hero:'sam'},{hero:'zeus'}],players:[{hp:20,x:-2},{hp:30,x:2}],events:[{id:1,type:'damage',actor:0,target:1,amount:5}]});
test('replica maps both perspectives and deduplicates replayed events',()=>{const r=new OnlineReplica({matchId:'m',round:1,selfIndex:1});const s=snapshot();assert.equal(r.accept(s),true);assert.equal(r.players[0].hp,30);assert.equal(r.players[0].x,-2);assert.equal(r.cards[0].hero,'zeus');assert.equal(r.drain()[0].target,0);r.accept(s);assert.deepEqual(r.drain(),[]);assert.equal(s.players[1].x,2);});
test('replica ignores stale and unrelated rounds without changing authoritative health',()=>{const r=new OnlineReplica({matchId:'m',round:1,selfIndex:1});r.accept(snapshot());for(const change of [{round:2},{matchId:'other'},{serverTime:999},{time:0},{selfIndex:0}])assert.equal(r.accept({...snapshot(),...change}),false);assert.equal(r.players[0].hp,30);});
test('commands contain only intents and monotonic sequences; never predict HP',()=>{const sent=[];const r=new OnlineReplica({matchId:'m',round:1,selfIndex:1,onInput:m=>sent.push(m)});r.accept(snapshot());assert.equal(r.request(1,'attack'),false);assert.equal(r.request(0,'attack'),true);assert.equal(r.request(0,'skill'),true);assert.deepEqual(sent.map(x=>x.seq),[4,5]);assert.equal(r.players[1].hp,20);assert.deepEqual(Object.keys(sent[0]),['type','matchId','round','seq','action']);r.accept({...snapshot(),serverTime:2000,time:2,state:'finished',winner:1});assert.equal(r.winner,0);assert.equal(r.request(0,'attack'),false);});

test('team results preserve authoritative values while mapping MVP to either seat',()=>{
 for(const selfIndex of [0,1]){
  const r=new OnlineReplica({matchId:'m',round:1,selfIndex,team:true});
  const rows=Array.from({length:6},(_,i)=>({hp:100+i,x:i,team:Math.floor(i/3)}));
  const stats=rows.map((p,i)=>({damage:i*13,healing:i*7,hp:p.hp}));
  r.accept({...snapshot(),selfIndex,players:rows,cards:rows.map((_,i)=>({hero:String(i)})),state:'finished',summary:{mvp:4,players:stats},events:[]});
  const expected=selfIndex===0?4:1;assert.equal(r.summary.mvp,expected);
  assert.deepEqual(r.summary.players[expected],stats[4]);
 }
});
