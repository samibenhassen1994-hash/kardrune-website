import test from 'node:test';
import assert from 'node:assert/strict';
import {PvpLobby} from '../src/index.js';
import {OnlineDuel} from '../src/online_duel.js';
import {saveMatch,recoverMatches} from '../src/match_journal.js';
import {generateBotDeck} from '../src/bot_policy.js';

test('new lobby instance restores authoritative round, accepted sequence and graveyard',async t=>{
 const records=new Map(),storage={
  async put(k,v){records.set(k,structuredClone(v));},async list(){return structuredClone(records);},
  async delete(k){records.delete(k);}
 };
 const lobby=new PvpLobby({storage,waitUntil(){}},{});
 const restored=new PvpLobby({storage,waitUntil(){}},{});
 const deck=generateBotDeck(250,()=>.5);
 const players=['left','right'].map(uid=>({uid,name:uid,protocol:2,used:deck.slice(0,3).map(c=>c.id),deck,chosen:deck[0],lastSeen:Date.now()}));
 const cards=players.map(p=>p.chosen),now=Date.now()-4000;
 const duel=new OnlineDuel({now,round:2,starter:1,cards,matchId:'recovery'});
 const match={id:'recovery',protocol:2,round:2,initiative:{starter:0},scores:[1,0],players,combat:duel};
 t.after(()=>{for(const l of [lobby,restored]){clearInterval(l.heartbeat);for(const m of l.matches.values()){clearTimeout(m.recoveryTimer);l.clearTimers(m);}for(const p of l.sockets.values())clearTimeout(p.graceTimer);}});
 duel.advance(now+3900);
 assert.equal(duel.input(0,{action:'dodge',seq:7,round:2,matchId:match.id},now+3900),true);
 saveMatch(lobby,match);
 await recoverMatches(restored);
 const resumed=restored.matches.get('recovery');
 assert.deepEqual(resumed.scores,[1,0]);assert.deepEqual(resumed.players[0].used,players[0].used);
 assert.equal(resumed.combat.engine.players[0].hp,duel.engine.players[0].hp);
 assert.equal(resumed.combat.engine.players[0].cooldowns.dodge,duel.engine.players[0].cooldowns.dodge);
 assert.equal(resumed.combat.sequences[0],7);assert.equal(resumed.combat.starter,1);
 assert.equal(resumed.combat.input(0,{action:'attack',seq:7,round:2,matchId:match.id},Date.now()),false);
 assert.ok(resumed.players[0].graceUntil>Date.now());
});

test('instance restart gives connected players a fresh grace even during a long load; both absent is void',async t=>{
 t.mock.timers.enable({apis:['setTimeout','setInterval']});
 const now=Date.now(),saved={version:1,id:'loading',savedAt:now-60000,round:1,scores:[0,0],initiative:{starter:1},
  loadDeadline:now+85000,loading:['a','b'],players:['a','b'].map(uid=>({uid,used:[],deck:[]}))};
 const state={storage:{list:async()=>new Map([['live3d:loading',saved]])},waitUntil(){}};
 const lobby=new PvpLobby(state,{});let result;
 lobby.finish=(m,reason,leaver)=>{result={reason,leaver};lobby.clearTimers(m);};
 await recoverMatches(lobby);
 t.mock.timers.tick(29999);assert.equal(result,undefined);
 t.mock.timers.tick(2);assert.deepEqual(result,{reason:'server_interrupted',leaver:undefined});
 clearInterval(lobby.heartbeat);
});
