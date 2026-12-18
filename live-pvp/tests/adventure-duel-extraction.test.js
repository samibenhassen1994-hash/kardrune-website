import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {rewardDuel} from '../src/adventure.js';
import * as extraction from '../src/adventure-credit.js';

test('new duel shards stay pending and settle once, with or without chest loot and chest quota',async t=>{
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
 CREATE TABLE forge_keys(uid TEXT,color TEXT,quantity INTEGER,PRIMARY KEY(uid,color));
 INSERT INTO players VALUES('a',0);
 INSERT INTO skill_wallets VALUES('a',7,0);
 INSERT INTO demo_saves VALUES('a','{"shards":7,"owned":["sam"]}',0,NULL);`);
 function migrate(n){db.exec(readFileSync(new URL('../../migrations/'+n+'.sql',import.meta.url),'utf8'));}
 migrate('0018_adventure_extraction');migrate('0021_adventure_orc_extraction');migrate('0022_adventure_chest_variance');migrate('0023_adventure_session_rewards');
 db.prepare('INSERT INTO adventure_kill_rewards(victim_run,room,winner_run,winner,victim,created_at,amount) VALUES(?,?,?,?,?,?,?)')
  .run('before','room','legacy','a',null,100,60);
 migrate('0024_adventure_duel_extraction');
 const wrap={prepare:sql=>({bind:(...args)=>{
  const params=sql.includes('?1')?[Object.fromEntries(args.map((a,i)=>['?'+(i+1),a]))]:args;
  const stmt=db.prepare(sql);
  return {run:async()=>stmt.run(...params),first:async col=>stmt.get(...params)?.[col]??null,batchRun:()=>sql.includes('RETURNING')?{results:stmt.all(...params)}:stmt.run(...params)};
 }}),batch:async list=>{
  db.exec('BEGIN');try{const results=list.map(s=>s.batchRun());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}
 }};
 const balance=()=>db.prepare('SELECT shards FROM skill_wallets').get().shards;
 const empty={shards:0,green:0,red:0,blue:0},chest={...empty,shards:15,green:1};
 const kill=(id,run)=>rewardDuel(wrap,'room',{id:run,uid:'a'},{id,bot:true},200);
 const settle=(run,loot)=>extraction.settleExtraction(wrap,run,'a',loot,true,300);
 assert.equal(balance(),67);
 assert.deepEqual(await settle('legacy',empty),{standard:false,duel:0});
 assert.equal(await kill('bot1','lost'),60);assert.equal(balance(),67); // no extraction
 assert.equal(await kill('bot2','run1'),60);
 assert.equal(await kill('bot3','run1'),45);
 assert.equal(balance(),67);
 assert.deepEqual(await settle('run1',chest),{standard:true,duel:105});
 assert.equal(balance(),187);
 assert.deepEqual(await settle('run1',chest),{standard:false,duel:0});
 assert.deepEqual(await settle('chest2',chest),{standard:true,duel:0});
 assert.equal(await kill('bot4','run3'),60);
 assert.deepEqual(await settle('run3',chest),{standard:false,duel:60});
 assert.equal(balance(),262);
 assert.equal(await kill('bot5','duel-only'),60);
 assert.deepEqual(await settle('duel-only',empty),{standard:false,duel:60});
 assert.equal(balance(),322);
 migrate('0025_adventure_royal_extraction');
 assert.deepEqual(await extraction.settleExtraction(wrap,'royal','a',empty,false,301,200),{standard:false,duel:0,contestShards:200,contestRed:1});
 assert.deepEqual(await extraction.settleExtraction(wrap,'royal','a',empty,false,302,200),{standard:false,duel:0,contestShards:0,contestRed:0});
 assert.equal(balance(),522);
 assert.equal(db.prepare("SELECT quantity FROM forge_keys WHERE color='red'").get().quantity,1);
 assert.equal(await kill('bot6','mixed'),60);
 assert.deepEqual(await extraction.settleExtraction(wrap,'mixed','a',chest,true,86400300,200),{standard:true,duel:60,contestShards:200,contestRed:1});
 assert.equal(balance(),797);
 assert.equal(db.prepare("SELECT quantity FROM forge_keys WHERE color='red'").get().quantity,2);
 assert.equal(db.prepare('SELECT count(*) n FROM adventure_extractions').get().n,3);
 assert.equal(db.prepare('SELECT count(*) n FROM adventure_duel_extractions').get().n,4);
 assert.deepEqual(JSON.parse(db.prepare('SELECT save_json FROM demo_saves').get().save_json),{shards:797,owned:['sam']});
});
