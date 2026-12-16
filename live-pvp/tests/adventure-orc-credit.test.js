import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {credit} from '../src/adventure-credit.js';
function setup(){
 const db=new DatabaseSync(':memory:');
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
 CREATE TABLE forge_keys(uid TEXT,color TEXT,quantity INTEGER,PRIMARY KEY(uid,color));
 INSERT INTO players VALUES('a',0),('b',1);
 INSERT INTO skill_wallets VALUES('a',7,0),('b',13,0);
 INSERT INTO demo_saves VALUES('a','{"owned":["sam:1"]}',3,NULL),('b','{}',1,NULL);`);
 db.exec(readFileSync(new URL('../../migrations/0018_adventure_extraction.sql',import.meta.url),'utf8'));
 db.prepare('INSERT INTO adventure_extractions VALUES(?,?,?,?,?,?,?)').run('old','a',15,1,0,0,42);
 db.exec(readFileSync(new URL('../../migrations/0021_adventure_orc_extraction.sql',import.meta.url),'utf8'));
 return {db,wrap:{prepare:sql=>({bind:(...args)=>({run:()=>db.prepare(sql).run(...args)})})}};
}
test('legacy history survives migration without re-accrediting money or keys',()=>{
 const {db}=setup();
 assert.equal(db.prepare('SELECT count(*) AS n FROM adventure_extractions').get().n,1);
 assert.equal(db.prepare('SELECT shards FROM skill_wallets WHERE uid=?').get('a').shards,22);
 assert.equal(db.prepare('SELECT revision FROM demo_saves WHERE uid=?').get('a').revision,4);
 assert.equal(db.prepare('SELECT quantity FROM forge_keys WHERE uid=? AND color=?').get('a','green').quantity,1);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 db.close();
});
test('boss-only loot and six chests can extract atomically with no duplicate credit',async()=>{
 const {db,wrap}=setup(),now=86400000;
 const boss={shards:100,green:0,blue:0,red:1,orcBoss:true};
 const all={shards:250,green:3,blue:0,red:4,orcBoss:true};
 assert.equal(await credit(wrap,'new','a',boss,now),true);
 assert.equal(await credit(wrap,'new','a',boss,now),false);
 assert.equal(await credit(wrap,'all','a',all,now),true);
 assert.equal(await credit(wrap,'third','a',boss,now),false);
 assert.equal(db.prepare('SELECT shards FROM skill_wallets WHERE uid=?').get('a').shards,372);
 assert.equal(db.prepare('SELECT quantity FROM forge_keys WHERE uid=? AND color=?').get('a','red').quantity,5);
 assert.equal(db.prepare('SELECT revision FROM demo_saves WHERE uid=?').get('a').revision,6);
 db.close();
});
test('oversized loot without the server marker and banned accounts do not pay',async()=>{
 const {db,wrap}=setup(),now=86400000;
 await assert.rejects(credit(wrap,'bad','a',{shards:250,green:3,blue:0,red:4},now));
 await assert.rejects(credit(wrap,'bad2','a',{shards:101,green:0,blue:0,red:1,orcBoss:true},now));
 await assert.rejects(credit(wrap,'ban','b',{shards:100,green:0,blue:0,red:1,orcBoss:true},now));
 assert.equal(db.prepare('SELECT count(*) AS n FROM adventure_extractions').get().n,1);
 assert.equal(db.prepare('SELECT shards FROM skill_wallets WHERE uid=?').get('b').shards,13);
 db.close();
});
