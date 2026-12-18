// Local-only harness. Run with Node 24 and the ws development package.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import {matchAdventure} from './src/adventure.js';
const {WebSocketServer}=createRequire(import.meta.url)('ws');
const root=fileURLToPath(new URL('../idle/',import.meta.url));
const port=8794,host='127.0.0.1:'+port,origin='http://'+host;
const db=new DatabaseSync(':memory:');
db.exec(`CREATE TABLE players(uid TEXT PRIMARY KEY,is_banned INTEGER);
 CREATE TABLE skill_wallets(uid TEXT PRIMARY KEY,shards INTEGER,updated_at INTEGER);
 CREATE TABLE demo_saves(uid TEXT PRIMARY KEY,save_json TEXT,revision INTEGER,updated_at TEXT);`);
for(const path of ['0015_idle_forge','0018_adventure_extraction','0019_adventure_duels','0020_adventure_bot_rewards','0023_adventure_session_rewards','0024_adventure_duel_extraction','0025_adventure_royal_extraction']){
 db.exec(await readFile(new URL('../migrations/'+path+'.sql',import.meta.url),'utf8'));
}
const bind=(sql,args)=>{
 const stmt=db.prepare(sql),a=sql.includes('?1')?[Object.fromEntries(args.map((v,i)=>[String(i+1),v]))]:args;
 return {run:async()=>stmt.run(...a),first:async col=>stmt.get(...a)?.[col]??null,
  batchRun:()=>sql.includes('RETURNING')?{results:stmt.all(...a)}:stmt.run(...a)};
};
const DB={prepare:sql=>({bind:(...args)=>bind(sql,args)}),batch:async list=>{
 db.exec('BEGIN');try{const results=list.map(s=>s.batchRun());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}
}};
const lobby={env:{ADVENTURE_BOTS_ENABLED:'true',DB}};
const card={hero:'sam',stage:2,id:'sam:2',attack:60,crit:10,hp:340,skillId:'C1',language:'it'};
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.mp3':'audio/mpeg','.wasm':'application/wasm','.png':'image/png'};
const server=createServer(async(req,res)=>{
 if(req.headers.host!==host)return res.writeHead(403).end();
 const path=new URL(req.url,origin).pathname;
 if(path==='/'){
  const data={...card,live:{ticket:'local',url:'ws://'+host+'/adventure'}};
  return res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#102035;color:white"><button onclick="location.reload()">Rientra nella prova locale</button><iframe style="position:fixed;inset:0;border:0;width:100%;height:100%" src="/idle/combat3d/territory.html?diagnostics=1#${encodeURIComponent(JSON.stringify(data))}"></iframe><script>onmessage=e=>{if(e.origin===location.origin&&e.data==='territory-exit')document.querySelector('iframe')?.remove()}</script>`);
 }
 const file=resolve(root,decodeURIComponent(path.replace(/^\/idle\//,'')));
 if(!path.startsWith('/idle/')||!file.startsWith(root))return res.writeHead(404).end();
 try{
  let body=await readFile(file);
  if(file.endsWith('territory-live.mjs'))body=body.toString().replace("url.protocol!=='wss:'","url.origin!=='ws://"+host+"'");
  if(file.endsWith('territory-session.mjs'))body=await readFile(new URL('../idle_flutter/web/combat3d/territory-session.mjs',import.meta.url));
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'}).end(body);
 }catch{res.writeHead(404).end();}
});
let current;
globalThis.WebSocketPair=class{constructor(){this[0]={};this[1]=current;}};
const BaseResponse=globalThis.Response;
globalThis.Response=class extends BaseResponse{constructor(body,options){
 if(options.status===101)return {status:101};
 super(body,options);
}};
const wss=new WebSocketServer({noServer:true});
server.on('upgrade',(req,socket,head)=>{
 if(req.headers.origin!==origin||req.headers.host!==host||!req.url.startsWith('/adventure?'))return socket.destroy();
 wss.handleUpgrade(req,socket,head,ws=>{
  const uid=crypto.randomUUID();
  db.prepare('INSERT INTO players VALUES(?,0)').run(uid);
  db.prepare('INSERT INTO skill_wallets VALUES(?,0,0)').run(uid);
  db.prepare("INSERT INTO demo_saves VALUES(?,'{}',0,NULL)").run(uid);
  current=ws;ws.accept=()=>{};
  const response=matchAdventure(lobby,{headers:new Headers({'X-Player':uid,'X-Card':JSON.stringify(card),'X-Name':'Sam '+uid.slice(0,4)})});
  current=null;
  if(response.status!==101)ws.close();
 });
});
server.listen(port,'127.0.0.1',()=>console.log(origin));
