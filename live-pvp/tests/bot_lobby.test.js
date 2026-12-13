import test from 'node:test';
import assert from 'node:assert/strict';
import {PvpLobby} from '../src/index.js';
import {generateBotDeck} from '../src/bot_policy.js';
import {buildHand} from '../src/rules.js';
import {OLYMPUS_HEROES} from '../../shared/skill_catalog.js';

function setup(t,ready=true){
 t.mock.timers.enable({apis:['setTimeout','setInterval']});
 const writes=[],jobs=[],values=new Map();
 const db={prepare:sql=>{
  const stmt={first:async()=>sql.includes('sqlite_master')?{name:'pvp_ranked_meta'}:sql.includes('bot_results_v1')?{value:ready?'ready':'no'}:{points:250},
   run:async()=>{writes.push({sql,args:stmt.args});return {};},bind(...args){stmt.args=args;return stmt;}};return stmt;
 },batch:async stmts=>Promise.all(stmts.map(s=>s.run()))};
 const state={waitUntil:p=>jobs.push(p),storage:{transaction:async f=>f({get:async k=>values.get(k),put:async(k,v)=>values.set(k,v)})}};
 const lobby=new PvpLobby(state,{DB:db,PVP_BOTS_ENABLED:'true'});
 const human=uid=>({uid,name:uid,avatar:'player',deck:generateBotDeck(250,()=>.5),used:[],chosen:null,match:null,lastSeen:Date.now(),ws:{readyState:1,messages:[],send(s){this.messages.push(JSON.parse(s));}}});
 const a=human('a');lobby.sockets.set('a',a);lobby.waiting=a;
 t.after(()=>{clearInterval(lobby.heartbeat);for(const m of lobby.matches.values())lobby.clearTimers(m);});
 return {lobby,a,human,writes,jobs,values,setReady:v=>{ready=v;}};
}
for(const [hero,divine] of Object.entries(OLYMPUS_HEROES)) test(`${hero} blessing is consumed once, isolated and cleared for a new match`,async t=>{
 const {lobby,a,human}=setup(t);const b=human('b');lobby.sockets.set('b',b);
 a.deck[0]={id:`${hero}:3`,hero,stage:3,attack:60,crit:8,skillId:divine.skillId};
 a.nextBlessing={skillId:'D1',type:'attack_pct',value:15};
 await lobby.startMatch(a,b);assert.equal(a.nextBlessing,null);
 const match=a.match;
 lobby.play(a,a.deck[0].id);lobby.play(b,b.deck[0].id);
 assert.deepEqual(a.nextBlessing,{skillId:divine.skillId,...divine.blessing});assert.equal(b.nextBlessing,null);
 lobby.ready(a);lobby.ready(b);
 lobby.play(a,buildHand(a.deck,a.used)[0].id);lobby.play(b,buildHand(b.deck,b.used)[0].id);
 const replay=a.ws.messages.filter(m=>m.type==='round_result').at(-1);
 assert.equal(replay.log.filter(e=>e.status==='next_card_blessing'&&e.source===0).length,1);
 assert.equal(a.nextBlessing,null);
 match.scores=[1,1];lobby.ready(a);lobby.ready(b);
 lobby.play(a,buildHand(a.deck,a.used)[0].id);lobby.play(b,buildHand(b.deck,b.used)[0].id);
 assert.equal(a.ws.messages.filter(m=>m.type==='round_result').at(-1).log.some(e=>e.status==='next_card_blessing'),false);
 await lobby.finish(match,'completed');
 a.nextBlessing={skillId:divine.skillId,...divine.blessing};
 await lobby.startMatch(a,b);assert.equal(a.nextBlessing,null);assert.equal(b.nextBlessing,null);
});
test('complete bot match uses D20, skill replay, automatic readiness and persists exactly once',async t=>{
 const {lobby,a,writes,jobs}=setup(t);await lobby.matchBot(a);
 assert.equal(a.ws.messages[0].type,'dice');
 const match=a.match,bot=match.players[1];assert.ok(bot.isBot);
 for(let n=0;n<3&&lobby.matches.has(match.id);n++){
  // Real server preparation timer, bounded by 15 seconds.
  t.mock.timers.tick(15000);
  assert.ok(bot.chosen);
  lobby.play(a,buildHand(a.deck,a.used)[0].id);
  const replay=a.ws.messages.filter(m=>m.type==='round_result').at(-1);
  assert.equal(a.used.length,3*(n+1));assert.equal(bot.used.length,3*(n+1));
  assert.ok(replay.log.length>0);assert.equal(match.awaiting.size,1);
  lobby.ready(a);
 }
 await Promise.all(jobs);
 assert.ok(a.ws.messages.some(m=>m.type==='finished'));
 const histories=writes.filter(w=>w.sql.includes('INSERT INTO pvp_bot_history'));
 assert.equal(histories.length,1);assert.equal(histories[0].args[1],'a');
 await lobby.finish(match,'completed');assert.equal(writes.filter(w=>w.sql.includes('INSERT INTO pvp_bot_history')).length,1);
});
test('human arrival during bot allocation wins race; cancelled queue never starts a bot',async t=>{
 const {lobby,a,human,writes}=setup(t);
 const pending=lobby.matchBot(a);const b=human('b');lobby.sockets.set('b',b);lobby.waiting=null;
 await lobby.startMatch(a,b);await pending;
 assert.equal(a.match.players[1],b);assert.equal(lobby.matches.size,1);
 assert.equal(writes.filter(w=>w.sql.includes('pvp_bot_history')).length,0);
 lobby.drop(a);await lobby.matchBot(a);assert.equal(lobby.matches.size,0);
});
test('two human participants complete D20, alternating rounds, replay acknowledgements and one result',async t=>{
 const {lobby,a,human,writes,jobs}=setup(t);
 const b=human('b');lobby.sockets.set('b',b);lobby.waiting=null;
 await lobby.startMatch(a,b);
 const match=a.match;
 const diceA=a.ws.messages.find(m=>m.type==='dice'),diceB=b.ws.messages.find(m=>m.type==='dice');
 assert.deepEqual(diceA.rolls,[...diceB.rolls].reverse());
 assert.equal(diceA.starter,1-diceB.starter);
 for(let n=0;n<3&&lobby.matches.has(match.id);n++){
  lobby.play(a,buildHand(a.deck,a.used)[0].id);
  lobby.play(b,buildHand(b.deck,b.used)[0].id);
  const replay=a.ws.messages.filter(m=>m.type==='round_result').at(-1);
  assert.equal(a.used.length,3*(n+1));assert.equal(b.used.length,3*(n+1));
  assert.equal(replay.starter,(diceA.starter+n)%2);
  assert.ok(replay.log.length>0);
  assert.equal(match.awaiting.size,2);lobby.ready(a);
  assert.equal(match.awaiting.size,1);lobby.ready(b);
 }
 await Promise.all(jobs);
 assert.equal(lobby.matches.size,0);
 assert.ok(match.round<=3);
 for(const p of [a,b])assert.equal(p.ws.messages.filter(m=>m.type==='finished').length,1);
 assert.equal(writes.filter(w=>w.sql.includes('INSERT INTO pvp_live_history')).length,1);
 assert.equal(writes.filter(w=>w.sql.includes('INSERT INTO pvp_bot_history')).length,0);
});
test('missing migration disables bot creation; disconnection clears bot timers and creates no reward',async t=>{
 const {lobby,a,writes,jobs,setReady}=setup(t,false);await lobby.matchBot(a);assert.equal(lobby.matches.size,0);
 setReady(true);
 await lobby.matchBot(a);lobby.drop(a);await Promise.all(jobs);
 t.mock.timers.tick(30000);
 const rows=writes.filter(w=>w.sql.includes('INSERT INTO pvp_bot_history'));
 assert.equal(rows.length,1);assert.equal(rows[0].args[6],'loss');
 assert.equal(lobby.matches.size,0);
});

test('human match cancels bot deadline and cannot create a second match',async t=>{
 const {lobby,a,human}=setup(t);
 let fired=0;
 a.botTimer=setTimeout(()=>{fired++;return lobby.matchBot(a);},15000);
 t.mock.timers.tick(14999);
 const b=human('b');lobby.sockets.set('b',b);lobby.waiting=null;
 lobby.startMatch(a,b);
 t.mock.timers.tick(10001);
 assert.equal(fired,0);
 assert.equal(lobby.matches.size,1);
 assert.equal(a.match,b.match);
 assert.equal(a.match.players.some(p=>p.isBot),false);
});

test('matchmaking rejects zero through eight cards before a socket is created',async t=>{
 const {lobby}=setup(t);
 for(let length=0;length<9;length++){
  const response=await lobby.fetch(new Request('https://lobby/connect',{headers:{Upgrade:'websocket','X-Player':'u','X-Deck':JSON.stringify(generateBotDeck(250,()=>.5).slice(0,length))}}));
  assert.equal(response.status,400);
 }
 assert.equal(lobby.sockets.size,1);
});

test('three real rounds place all nine distinct drawn cards in both graveyards',async t=>{
 const {lobby,a,human,jobs}=setup(t),b=human('b');lobby.sockets.set('b',b);lobby.waiting=null;
 await lobby.startMatch(a,b);const match=a.match;
 for(let n=0;n<3;n++){
  const hands=[a,b].map(p=>buildHand(p.deck,p.used));
  assert.ok(hands.every(h=>h.length===3));
  lobby.play(a,hands[0][0].id);lobby.play(b,hands[1][0].id);
  assert.equal(a.used.length,(n+1)*3);assert.equal(b.used.length,(n+1)*3);
  if(n===1)match.scores=[1,1];
  if(n<2){lobby.ready(a);lobby.ready(b)}
 }
 assert.equal(new Set(a.used).size,9);assert.equal(new Set(b.used).size,9);
 assert.deepEqual(buildHand(a.deck,a.used),[]);
 lobby.ready(a);lobby.ready(b);await Promise.all(jobs);
});

for(const cpu of [false,true])test(`online protocol completes sequential duels with ${cpu?'CPU':'two humans'}`,async t=>{
 const {lobby,a,human,jobs,writes}=setup(t);a.protocol=2;
 let b;if(cpu){await lobby.matchBot(a);b=a.match.players[1];}else{b=human('b');b.protocol=2;lobby.sockets.set('b',b);await lobby.startMatch(a,b);}
 const match=a.match;assert.equal(match.protocol,2);
 for(let round=1;round<=3&&lobby.matches.has(match.id);round++){
  lobby.play(a,buildHand(a.deck,a.used)[0].id);lobby.play(b,buildHand(b.deck,b.used)[0].id);
  assert.equal(match.combat,null);
  lobby.combatReady(a,{matchId:match.id,round:round+1});assert.equal(match.combat,null);
  lobby.combatReady(a,{matchId:match.id,round});
  if(!cpu){assert.equal(match.combat,null);lobby.combatReady(b,{matchId:match.id,round});}
  assert.ok(match.combat);const start=match.combat.startedAt;
  for(let ms=100;ms<=60000&&!match.awaiting;ms+=100)lobby.tickCombat(match,start+ms);
  assert.ok(match.awaiting);assert.equal(a.used.length,round*3);assert.equal(b.used.length,round*3);
  const state=a.ws.messages.filter(m=>m.type==='combat_state').at(-1);assert.equal(state.state,'finished');assert.equal(state.protocol,2);
  lobby.ready(a);if(!cpu)lobby.ready(b);
 }
 await Promise.all(jobs);assert.equal(lobby.matches.size,0);
 assert.equal(writes.filter(w=>w.sql.includes(cpu?'INSERT INTO pvp_bot_history':'INSERT INTO pvp_live_history')).length,1);
});

test('online asset loading timeout is void and cannot create a rewarded win',async t=>{
 const {lobby,a,human,jobs}=setup(t),b=human('b');a.protocol=2;b.protocol=2;lobby.sockets.set('b',b);await lobby.startMatch(a,b);
 const match=a.match;lobby.play(a,buildHand(a.deck,a.used)[0].id);lobby.play(b,buildHand(b.deck,b.used)[0].id);
 a.lastSeen=b.lastSeen=Date.now()+100000;t.mock.timers.tick(90001);await Promise.all(jobs);
 assert.equal(lobby.matches.size,0);for(const p of [a,b]){const e=p.ws.messages.find(m=>m.type==='finished');assert.equal(e.reason,'combat_loading_timeout');assert.equal(e.reward,0);assert.equal(e.winner,'draw');}
});

test('mixed client versions share human matchmaking with legacy round negotiation',async t=>{
 const {lobby,a,human}=setup(t),b=human('b');
 a.protocol=2;b.protocol=1;lobby.sockets.set(b.uid,b);
 await lobby.startMatch(a,b);
 assert.equal(a.match,b.match);assert.equal(a.match.protocol,1);
 lobby.play(a,buildHand(a.deck,a.used)[0].id);lobby.play(b,buildHand(b.deck,b.used)[0].id);
 assert.ok(a.ws.messages.some(e=>e.type==='round_result'));assert.equal(a.match.combat,null);
});

for(const round of [0,1])test('3v3 synchronized start waits for both devices, round '+round,t=>{
 const {lobby,a,human}=setup(t),b=human('b');
 const m={id:'sync',team:true,protocol:2,players:[a,b],round,combatLoading:new Set(['a','b'])};
 a.match=b.match=m;lobby.matches.set(m.id,m);
 const ping={matchId:m.id,round,sent:42};
 lobby.sceneReady(a,ping);lobby.combatReady(a,ping);
 assert.equal(m.combatLoading.size,2);
 lobby.sceneReady(b,{...ping,round:round+1});
 lobby.sceneReady(a,ping);assert.equal(a.ws.messages.at(-1).startAt,null);
 lobby.sceneReady(b,ping);const clock=b.ws.messages.at(-1);
 assert.equal(clock.startAt-clock.serverTime,1200);
 lobby.sceneReady(a,ping);assert.equal(a.ws.messages.at(-1).startAt,clock.startAt);
 assert.deepEqual(m.sceneReady,['a','b']);
});
test('CPU needs no scene signal',t=>{
 const {lobby,a}=setup(t);
 a.match={id:'cpu',team:true,round:0,combatLoading:new Set(['a'])};
 lobby.matches.set('cpu',a.match);
 lobby.sceneReady(a,{matchId:'cpu',round:0,sent:1});
 assert.ok(a.ws.messages.at(-1).startAt);
});
