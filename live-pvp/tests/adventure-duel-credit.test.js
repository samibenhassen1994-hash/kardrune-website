import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {joinAdventure} from '../src/adventure.js';
import {spawn} from '../src/adventure-bots.js';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

test('live room: lethal hit -> SQLite balance -> prize message, real and simulated rivals',async t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:100000});
 const previous=[globalThis.WebSocketPair,globalThis.Response];
 const db=new DatabaseSync(':memory:');
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
 INSERT INTO players VALUES('a',0),('b',0);
 INSERT INTO skill_wallets VALUES('a',7,0);
 INSERT INTO demo_saves VALUES('a','{"shards":7}',3,NULL);`);
 for(const f of ['0019_adventure_duels','0020_adventure_bot_rewards'])
   db.exec(readFileSync(new URL('../../migrations/'+f+'.sql',import.meta.url),'utf8'));
 class Socket extends EventTarget{ messages=[]; accept(){} close(){} send(s){this.messages.push(JSON.parse(s));} emit(data){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(data)}));}}
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket();}};
 globalThis.Response=class{constructor(_,init){this.status=init.status;}};
 const card={hero:'sam',stage:1,attack:30,crit:0,hp:240,skillId:'C1'};
 for(const [type,age,award,cumulative] of [['bot',5,0,7],['human',0,50,57],['bot',20,50,107],['bot',20,0,107]]){
 const room={random:Math.random,serial:0,names:new Set(),env:{ADVENTURE_BOTS_ENABLED:'false',DB:{prepare:sql=>({bind:(...args)=>({run:()=>db.prepare(sql).run(...args)})})}}};
 try {
 const join=id=>{assert.equal(joinAdventure(room,{headers:new Headers({'X-Player':id,'X-Name':id,'X-Card':JSON.stringify(card)})}).status,101);
 const s=room.explorers.get(id);s.ws.emit({type:'ready'});return s;};
 const a=join('a');
 const b=type==='human'?join('b'):spawn(room,map,Date.now());
 assert.ok(b);
 a.born-=age*1000;b.born-=age*1000;
 Object.assign(a.game.players[0],{x:0,z:0});
 Object.assign(b.game.players[0],{x:1,z:0,hp:3});
 b.game.setAutoAttack(false);
 for(let i=0;i<30;i++){t.mock.timers.tick(50);await Promise.resolve();}
 assert.equal(a.game.duels,1,type+' age '+age);
 assert.deepEqual(a.ws.messages.filter(f=>f.type==='prize'),[{type:'prize',amount:award,earned:award}]);
 assert.equal(db.prepare('SELECT shards FROM skill_wallets').get().shards,cumulative);
 assert.equal(JSON.parse(db.prepare('SELECT save_json FROM demo_saves').get().save_json).shards,cumulative);
 }finally{for(const s of [...room.explorers.values()])if(!s.bot)s.end();}
 }
 [globalThis.WebSocketPair,globalThis.Response]=previous;
 db.close();
});
