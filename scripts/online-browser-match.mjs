import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {ensureRankedSchema} from '../functions/api/_lib/ranked_store.js';
import {createReadStream,existsSync,readFileSync,readdirSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {PvpLobby} from '../live-pvp/src/index.js';
import {generateBotDeck} from '../live-pvp/src/bot_policy.js';

// Run on loopback with two independent browser contexts; never uses live accounts.
const require=createRequire(process.env.KR_BROWSER_PACKAGES || import.meta.url);
const {chromium}=require('playwright-core');
const {WebSocketServer}=require('ws');
const root=fileURLToPath(new URL('../idle_flutter/build/browser-fixture',import.meta.url)).replace(/[\\/]$/,''),writes=[];
const network={snapshots:0,bytes:0},serverCost=[];
const history=new Map(),dropped=new Set(),resumed=new Set();
assert.ok(existsSync(resolve(root,'main.dart.js')),'Build tool/online_arena_browser.dart before running');
const fixture=new DatabaseSync(':memory:');
fixture.exec('PRAGMA foreign_keys=ON');
const db={prepare(sql){
 const query=fixture.prepare(sql);let params=[];
 return {bind(...values){params=values;return this;},
  async first(){return query.get(...params);},
  async run(){const result=query.run(...params);writes.push(sql);return {meta:result};}};
},async batch(stmts){
 fixture.exec('BEGIN');try{const results=[];for(const stmt of stmts)results.push(await stmt.run());fixture.exec('COMMIT');return results;}
 catch(e){fixture.exec('ROLLBACK');throw e;}
}};
const migrations=new URL('../migrations/',import.meta.url);
for(const file of readdirSync(migrations).filter(f=>f.endsWith('.sql')).sort()){
 if(file.startsWith('0013'))await ensureRankedSchema({DB:db});
 fixture.exec(readFileSync(new URL(file,migrations),'utf8'));
}
for(const uid of ['human0','human1','cpu0']){
 fixture.prepare('INSERT INTO players(uid) VALUES(?)').run(uid);
 fixture.prepare('INSERT INTO demo_saves(uid,save_json) VALUES(?,?)').run(uid,'{}');
}
const names=new Map(),journal=new Map();
const storage={transaction:f=>f({get:k=>names.get(k),put:(k,v)=>names.set(k,v)}),
 async put(k,v){journal.set(k,structuredClone(v));},async delete(k){journal.delete(k);}};
const lobby=new PvpLobby({waitUntil:p=>p.catch(console.error),storage},{DB:db,PVP_BOTS_ENABLED:'true',PVP_TEAM3_ENABLED:process.env.KR_TEAM==='1'?'true':'false'});
const originalTick=lobby.tickCombat.bind(lobby);lobby.tickCombat=(...args)=>{const start=performance.now();try{return originalTick(...args);}finally{serverCost.push(performance.now()-start);}};
const server=createServer((req,res)=>{
 if(req.url.split('?')[0]==='/'){res.setHeader('content-type','text/html');return res.end('<html><head><base href="/"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script src="flutter_bootstrap.js"></script></body></html>');}
 if(req.url==='/favicon.ico'){res.writeHead(204);return res.end();}
 const file=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+sep)||!existsSync(file)){if(!file.endsWith('favicon.ico'))console.error('missing asset',file);res.writeHead(404);return res.end();}
 res.setHeader('content-type',({'.mjs':'text/javascript','.js':'text/javascript','.json':'application/json','.html':'text/html','.css':'text/css','.wasm':'application/wasm'})[extname(file)]||'application/octet-stream');
 createReadStream(file).pipe(res);
});
const wss=new WebSocketServer({server});let mode='human';
// Adapt the Cloudflare WebSocket upgrade primitives only. Matchmaking, resume,
// command validation and socket handlers run through PvpLobby.fetch unchanged.
let upgrading;
globalThis.WebSocketPair=class {constructor(){return {0:{},1:upgrading};}};
const NativeResponse=globalThis.Response;
globalThis.Response=class extends NativeResponse {
 constructor(body,options){super(body,options?.status===101?{status:200}:options);}
};
wss.on('connection',async(ws,req)=>{
 const url=new URL(req.url,'http://localhost'),uid=url.searchParams.get('uid');
 const log=history.get(uid)||[];history.set(uid,log);
 let ticks=0,prepareAt=0;
 const send=ws.send.bind(ws);
 ws.send=payload=>{
  const msg=JSON.parse(payload);if(msg.type==='combat_state'){network.snapshots++;network.bytes+=Buffer.byteLength(payload);}
  if(msg.type==='combat_prepare')prepareAt=performance.now();
  if(msg.type!=='ping'&&msg.type!=='combat_state')log.push(msg);
  send(payload);
  if(msg.type==='combat_state' && uid.endsWith('0') && ++ticks===8 && !dropped.has(uid)){
   dropped.add(uid);setTimeout(()=>ws.terminate(),0);
  }
  if(msg.type==='hand' && url.searchParams.has('resume'))resumed.add(uid);
 };
 ws.on('message',data=>{const m=JSON.parse(data.toString());if(m.type==='combat_ready'&&prepareAt)console.log(uid,'round',m.round,'prepare-to-ready ms',Math.round(performance.now()-prepareAt));if(m.type==='combat_input')console.log(uid,m.action,m.seq);});
 ws.accept=()=>{};upgrading=ws;
 await lobby.fetch(new Request('https://lobby/connect',{headers:{
  Upgrade:'websocket','X-Player':uid,'X-Name':uid,'X-Combat-Protocol':'2',
  'X-Resume-Match':url.searchParams.get('resume')||'','X-Deck':JSON.stringify(generateBotDeck(250,()=>.5).map(c=>({...c,skillId:c.stage===3?'E1':'N2'})))
 }}));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.KR_CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 for(mode of (process.env.KR_MATCH_MODE ? [process.env.KR_MATCH_MODE] : ['human','cpu'])){
  const contexts=[],pages=[];
  try{
   for(let i=0;i<(mode==='human'?2:1);i++){
    const ctx=await browser.newContext({viewport:{width:390,height:844}});contexts.push(ctx);
    const page=await ctx.newPage();pages.push(page);
    page.on('pageerror',e=>console.error('renderer:',e.message));
    page.on('console',m=>{if(m.type()==='error')console.error(m.text());});
    await page.goto('http://127.0.0.1:'+server.address().port+'/?uid='+mode+i+(i===0?'&reconnect=1':''));
   }
   await Promise.all(pages.map(async(page,index)=>{
    const uid=mode+index;
    // Initiative starts automatically; no click is sent by this test.
    for(const action of ['guard','attack','dodge','attack']){
     const button=page.frameLocator('iframe').locator(process.env.KR_TEAM==='1'?'.team-skill button:enabled':'#rt-'+action+':enabled').first();
     await button.click({timeout:150000});
     await page.waitForTimeout(500);
     if(history.get(uid)?.some(e=>e.type==='combat_ack'&&e.accepted))break;
    }
    const acks=history.get(uid)?.filter(e=>e.type==='combat_ack');
    assert.ok(acks?.some(e=>e.accepted),uid+' inputs: '+JSON.stringify(acks));
    if(process.env.KR_TEAM==='1'){await page.waitForTimeout(2000);const frame=page.frames().find(f=>f.url().includes('duel.html'));console.log('performance',uid,await frame.evaluate(()=>window.kardrunePerformance?.()));}
    await page.waitForFunction(()=>!!document.body.dataset.result,null,{timeout:350000});
    if(process.env.KR_TEAM==='1'){await page.frameLocator('iframe').locator('.team-results').waitFor({timeout:15000});assert.equal(await page.frameLocator('iframe').locator('.team-stats article').count(),6);if(process.env.KR_SCREENSHOT){await page.waitForTimeout(1000);await page.screenshot({path:process.env.KR_SCREENSHOT});}}
   }));
   assert.ok(resumed.has(mode+'0'),'Flutter resumed its own match');
   for(let index=0;index<pages.length;index++){
    const events=history.get(mode+index);
    assert.ok(events.some(e=>e.type==='combat_ack'&&e.accepted),'server acknowledged Flutter frame input');
    assert.equal(events.at(-1).reason,'completed');
    const rounds=events.filter(e=>e.type==='round_result');
    if(process.env.KR_TEAM==='1'){const prepare=events.find(e=>e.type==='combat_prepare'&&e.phase==='combat');assert.equal(prepare.cards.length,6);assert.equal(prepare.team,true);}else assert.ok(rounds.length>=2&&rounds.length<=3);
    assert.ok(rounds.every(r=>r.log.some(e=>e.damage>0)));
    console.log(mode,rounds.length,'rounds, score',events.at(-1).score);
   }
  }finally{await Promise.all(contexts.map(ctx=>ctx.close()));}
 }
 assert.equal(writes.filter(sql=>sql.includes('INSERT INTO pvp_live_history')).length,process.env.KR_MATCH_MODE==='cpu'?0:1);
 assert.equal(writes.filter(sql=>sql.includes('INSERT INTO pvp_bot_history')).length,process.env.KR_MATCH_MODE==='human'?0:1);
 assert.deepEqual(fixture.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(journal.size,0,'finished matches release persistent records');
 console.log('network',network,'mean snapshot bytes',Math.round(network.bytes/network.snapshots),'local mean tick ms',serverCost.reduce((a,b)=>a+b,0)/serverCost.length);
}finally{fixture.close();await browser?.close();clearInterval(lobby.heartbeat);for(const m of lobby.matches.values())lobby.clearTimers(m);wss.close();server.close();}
