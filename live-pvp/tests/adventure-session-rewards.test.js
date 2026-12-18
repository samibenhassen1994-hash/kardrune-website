import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {rewardDuel} from '../src/adventure.js';

function setup(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
 INSERT INTO players VALUES('a',0),('b',0),('c',0);
 INSERT INTO skill_wallets VALUES('a',7,0),('b',0,0);
 INSERT INTO demo_saves VALUES('a','{"owned":["sam"],"shards":7}',3,NULL),('b','{}',0,NULL);`);
 function migrate(file){db.exec(readFileSync(new URL('../../migrations/'+file+'.sql',import.meta.url),'utf8'));}
 const d1={prepare:sql=>({bind:(...args)=>({first:async col=>db.prepare(sql).get(...args)?.[col]??null})})};
 const balance=(uid='a')=>db.prepare('SELECT shards FROM skill_wallets WHERE uid=?').get(uid).shards;
 return {db,migrate,d1,balance};
}
const human=(uid,id)=>({uid,id}),bot=id=>({bot:true,id});
test('one session shares 60, 45, 30, 15, 10, 10 between real players and bots',async t=>{
 const {db,migrate,d1,balance}=setup(t);migrate('0023_adventure_session_rewards');migrate('0024_adventure_duel_extraction');
 const a=human('a','a-run-1'),pay=(victim,now=100)=>rewardDuel(d1,'room',a,victim,now);
 assert.equal(await pay(bot('bot-1')),60);
 assert.equal(await pay(human('b','b-run-1')),45);
 assert.equal(await pay(bot('bot-1')),0);
 assert.equal(await pay(human('b','b-run-2')),0);
 assert.equal(await pay(bot('bot-2')),30);
 assert.equal(await pay(human('c','c-run-1'),86400100),15);
 assert.equal(await pay(bot('bot-3')),10);
 assert.equal(await pay(bot('bot-4')),10);
 assert.equal(balance(),7);
 assert.deepEqual(JSON.parse(db.prepare('SELECT save_json FROM demo_saves WHERE uid=?').get('a').save_json),{owned:['sam'],shards:7});
 assert.equal(db.prepare('SELECT revision FROM demo_saves WHERE uid=?').get('a').revision,3);
 assert.equal(db.prepare('SELECT count(*) n FROM adventure_kill_rewards').get().n,6);
});
test('new expedition resets even in the same room and concurrent distinct kills claim distinct steps',async t=>{
 const {db,migrate,d1,balance}=setup(t);migrate('0023_adventure_session_rewards');migrate('0024_adventure_duel_extraction');
 const a=human('a','a-run-1');
 const both=await Promise.all([bot('a-bot'),bot('b-bot')].map(v=>rewardDuel(d1,'room',a,v,200)));
 assert.deepEqual(both,[60,45]);
 const newRun=human('a','a-run-2');
 assert.equal(await rewardDuel(d1,'room',newRun,bot('new-bot'),205),60);
 assert.equal(await rewardDuel(d1,'room',newRun,bot('a-bot'),207),0);
 assert.equal(await rewardDuel(d1,'room',bot('killer'),human('a','target'),210),0);
 assert.equal(await rewardDuel(d1,'room',human('b','b-run'),bot('b-unique'),211),60);
 assert.equal(balance(),7);assert.equal(balance('b'),0);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});
test('migration keeps previous credits intact and rejects a banned winner atomically',async t=>{
 const {db,migrate,d1,balance}=setup(t);
 migrate('0019_adventure_duels');migrate('0020_adventure_bot_rewards');
 db.prepare('INSERT INTO adventure_duels VALUES(?,?,?,?,?)').run('legacy','old','a','b',90);
 db.prepare('INSERT INTO adventure_bot_rewards VALUES(?,?,?,?,?)').run('legacy-bot','old','a',91,50);
 assert.equal(balance(),107);
 migrate('0023_adventure_session_rewards');migrate('0024_adventure_duel_extraction');
 assert.equal(balance(),107);
 assert.equal(db.prepare('SELECT count(*) n FROM adventure_duels').get().n,1);
 assert.equal(db.prepare('SELECT count(*) n FROM adventure_bot_rewards').get().n,1);
 db.prepare('UPDATE players SET is_banned=1 WHERE uid=?').run('a');
 await assert.rejects(rewardDuel(d1,'room',human('a','a-run'),bot('once'),100),/ACCOUNT_UNAVAILABLE/);
 assert.equal(balance(),107);
 assert.equal(db.prepare('SELECT count(*) n FROM adventure_kill_rewards').get().n,0);
});
