import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync,sign} from 'node:crypto';
import {onRequestGet as me} from '../../functions/api/me.js';
import {onRequestPost as nameEndpoint} from '../../functions/api/name.js';
import {normalizeDisplayName,chooseNameOnce,chosenNameFor,publicNameFor} from '../../functions/api/_lib/name_store.js';

function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE players(uid TEXT PRIMARY KEY,display_name TEXT,updated_at TEXT);
  CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);
  INSERT INTO players(uid,display_name) VALUES('u1','Old Firebase');
  INSERT INTO demo_saves(uid,save_json,revision) VALUES('u1','{"name":"Old","shards":900,"owned":["sam:1"]}',3);`);
 const wrap=stmt=>({
  bind(...args){const bound={
   first:async()=>stmt.get(...args),
   run:async()=>({meta:{changes:stmt.run(...args).changes}}),
  };return bound},
  run:async()=>stmt.run(),
 });
 const env={DB:{prepare:sql=>wrap(db.prepare(sql)),batch:async statements=>{
  db.exec('BEGIN');try{const out=[];for(const s of statements)out.push(await s.run());db.exec('COMMIT');return out}
  catch(e){db.exec('ROLLBACK');throw e}
 }}};
 return {db,env};
}

test('player names support translated alphabets but reject defaults and malformed text',()=>{
 assert.equal(normalizeDisplayName('Luna'),'Luna');
 assert.equal(normalizeDisplayName('李明月'),'李明月');
 for(const invalid of ['a','Runebearer','<script>','A\\nB','x'.repeat(17),null,'Luna Rosa',' Admin','Admin01','kardrune99','FUCK999','c4zzo','puttana','Scheiße','死ね','씨발','傻逼']){
  assert.equal(normalizeDisplayName(invalid),null,String(invalid));
 }
});

test('first name wins; subsequent attempts cannot change PvP identity or saved name',async()=>{
 const {db,env}=fixture();
 assert.deepEqual(await chooseNameOnce(env,'u1','Luna'),{chosen:true,name:'Luna'});
 assert.equal(await chosenNameFor(env,'u1'),'Luna');
 assert.equal(db.prepare('SELECT display_name FROM players WHERE uid=?').get('u1').display_name,'Luna');
 const row=db.prepare('SELECT save_json,revision FROM demo_saves WHERE uid=?').get('u1');
 assert.equal(JSON.parse(row.save_json).name,'Luna');
 assert.equal(JSON.parse(row.save_json).shards,900);
 assert.equal(row.revision,4);
 assert.deepEqual(await chooseNameOnce(env,'u1','Other'),{chosen:false,name:'Luna'});
 assert.equal(db.prepare('SELECT display_name FROM players WHERE uid=?').get('u1').display_name,'Luna');
 assert.equal(db.prepare('SELECT revision FROM demo_saves WHERE uid=?').get('u1').revision,4);
 db.close();
});

test('legitimate unicode names without spaces stay usable',()=>{
 for(const name of ['Luna','Drago_7','玩家123','さくら','김하늘','María','Mädchen','李明月']){
  assert.equal(normalizeDisplayName(name),name,name);
 }
});

test('guest handles are unique, persistent and independent of save data',async()=>{
 const {db,env}=fixture();
 db.prepare('INSERT INTO players(uid,display_name) VALUES(?,?)').run('u2','Runebearer');
 const first=await publicNameFor(env,{uid:'u1',isAnonymous:true});
 const second=await publicNameFor(env,{uid:'u2',isAnonymous:true});
 assert.match(first.name,/^Guest#\d{4,}$/);
 assert.match(second.name,/^Guest#\d{4,}$/);
 assert.notEqual(first.name,second.name);
 assert.deepEqual(await publicNameFor(env,{uid:'u1',isAnonymous:true}),first);
 assert.equal(db.prepare('SELECT display_name FROM players WHERE uid=?').get('u1').display_name,first.name);
 const row=db.prepare('SELECT save_json,revision FROM demo_saves WHERE uid=?').get('u1');
 assert.equal(JSON.parse(row.save_json).name,'Old');
 assert.equal(row.revision,3);
 assert.deepEqual(await publicNameFor(env,{uid:'u1',isAnonymous:false}),{name:null,guestName:null});
 assert.equal(db.prepare('SELECT display_name FROM players WHERE uid=?').get('u1').display_name,first.name);
 assert.equal(normalizeDisplayName(first.name),null);
 assert.deepEqual(await chooseNameOnce(env,'u1','Luna'),{chosen:true,name:'Luna'});
 assert.equal(db.prepare('SELECT display_name FROM players WHERE uid=?').get('u1').display_name,'Luna');
 db.close();
});

test('a guest alias does not erase a previously chosen name when the account links',async()=>{
 const {db,env}=fixture();
 await chooseNameOnce(env,'u1','Luna');
 const guest=await publicNameFor(env,{uid:'u1',isAnonymous:true});
 assert.match(guest.name,/^Guest#\d{4,}$/);
 assert.equal(guest.guestName,guest.name);
 assert.equal(await chosenNameFor(env,'u1'),'Luna');
 assert.deepEqual(await publicNameFor(env,{uid:'u1',isAnonymous:false}),{name:'Luna',guestName:null});
 assert.equal(db.prepare('SELECT display_name FROM players WHERE uid=?').get('u1').display_name,'Luna');
 db.close();
});

test('profile and naming endpoints distinguish a guest from the same linked UID',async t=>{
 const {db,env}=fixture();
 t.after(()=>db.close());
 db.exec(`ALTER TABLE players ADD COLUMN avatar TEXT DEFAULT 'player';
  ALTER TABLE players ADD COLUMN created_at TEXT;
  ALTER TABLE players ADD COLUMN is_banned INTEGER DEFAULT 0;
  CREATE TABLE player_roles(uid TEXT PRIMARY KEY,role TEXT);
 `);
 env.FIREBASE_PROJECT_ID='test-guest-names';
 const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
 const kid='guest-profile-test';
 t.mock.method(globalThis,'fetch',async()=>Response.json({keys:[
  {...publicKey.export({format:'jwk'}),kid,alg:'RS256'},
 ]}));
 const request=(provider,method='GET',path='me')=>{
  const now=Math.floor(Date.now()/1000);
  const encode=data=>Buffer.from(JSON.stringify(data)).toString('base64url');
  const message=encode({alg:'RS256',kid})+'.'+encode({
   sub:'u1',iat:now,auth_time:now,exp:now+600,aud:env.FIREBASE_PROJECT_ID,
   iss:'https://securetoken.google.com/'+env.FIREBASE_PROJECT_ID,
   firebase:{sign_in_provider:provider},
  });
  const jwt=message+'.'+sign('RSA-SHA256',Buffer.from(message),privateKey).toString('base64url');
  return new Request('https://test.invalid/api/'+path,{method,headers:{authorization:'Bearer '+jwt},
   ...(method==='POST'?{body:JSON.stringify({name:'Luna'})}:{})});
 };
 const profile=await (await me({env,request:request('anonymous')})).json();
 assert.match(profile.guestName,/^Guest#\d{4,}$/);
 assert.equal(profile.player.display_name,profile.guestName);
 assert.equal(profile.nameChosen,true);
 assert.equal((await nameEndpoint({env,request:request('anonymous','POST','name')})).status,403);
 const linked=await (await me({env,request:request('password')})).json();
 assert.equal(linked.player.uid,profile.player.uid);
 assert.equal(linked.guestName,profile.guestName);
 assert.equal(linked.nameChosen,false);
 assert.equal((await nameEndpoint({env,request:request('password','POST','name')})).status,200);
 const renamed=await (await me({env,request:request('password')})).json();
 assert.equal(renamed.player.display_name,'Luna');
 assert.equal(renamed.guestName,null);
 assert.equal(renamed.nameChosen,true);
});
