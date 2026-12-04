import test from 'node:test';
import assert from 'node:assert/strict';
import {TeamDraft} from '../src/team_draft.js';
const decks=()=>[0,1].map(side=>Array.from({length:9},(_,i)=>({id:`${side}:${i}`})));
test('six alternating public picks, three private options, no reused cards',()=>{
 const d=new TeamDraft(decks(),1,100);
 for(let n=0;n<6;n++){
  const side=(1+n)%2, own=d.snapshot(side),other=d.snapshot(1-side);
  assert.equal(own.activeSide,side);assert.equal(own.hand.length,3);assert.equal(other.hand.length,0);
  assert.equal(d.pick(1-side,own.hand[0].id,100+n),false);
  assert.equal(d.pick(side,own.hand[0].id,100+n),true);
  assert.equal(d.snapshot(1-side).teams[side].length,Math.floor(n/2)+1);
 }
 assert.equal(d.done,true);assert.deepEqual(d.used.map(x=>x.length),[9,9]);
 assert.deepEqual(d.teams.map(x=>x.length),[3,3]);
 assert.equal(d.pick(0,'0:0',999),false);
});
test('deadline is ten seconds and expired choices cannot override automatic pick',()=>{
 const d=new TeamDraft(decks(),0,100);assert.equal(d.deadline,10100);
 assert.equal(d.expire(10099,()=>0),false);
 assert.equal(d.pick(0,'0:2',10100),false);
 assert.equal(d.expire(10100,()=>0),true);assert.equal(d.teams[0][0].id,'0:0');
 assert.equal(d.activeSide,1);assert.equal(d.deadline,20100);
 assert.equal(d.expire(10100,()=>0),false);
});
test('reject invalid decks and initiative',()=>{
 assert.throws(()=>new TeamDraft([[],[]],0,0));
 assert.throws(()=>new TeamDraft(decks(),2,0));
 const bad=decks();bad[0][1]=bad[0][0];assert.throws(()=>new TeamDraft(bad,0,0));
});
