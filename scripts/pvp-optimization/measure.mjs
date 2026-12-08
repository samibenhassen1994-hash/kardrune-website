import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,existsSync,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {summarize,resources} from '../../benchmarks/metrics.mjs';
const root=resolve('.'),kind=process.argv[2]||'before',quality=process.argv[3]||'medium';
const tag='checkpoint/pre-official-three-optimization-20261207';
const require=createRequire(process.env.KR_BROWSER_PACKAGES||'C:/Users/samib/.codex/plugins/cache/openai-bundled/browser/26.1201.41126/package.json');
const {chromium}=require('playwright-core');const cache=new Map();mkdirSync('benchmark-work',{recursive:true});
const server=createServer((req,res)=>{
 try{
 const pathname=new URL(req.url,'http://local').pathname.replace(/^\/idle\/combat3d\//,'/idle_flutter/web/combat3d/');
 let file=resolve(root,'.'+pathname);if(!file.startsWith(root+sep)){res.writeHead(403);return res.end();}
 if(existsSync(file)&&statSync(file).isDirectory())file+='/index.html';
 const extension=extname(file);let body;
 if(kind==='before'&&['.html','.mjs','.js','.json','.css'].includes(extension)){
  const relative=file.slice(root.length+1).replaceAll('\\','/');
  if(!cache.has(relative))cache.set(relative,execFileSync('git',['show',`${tag}:${relative}`],{maxBuffer:30*1024*1024}));body=cache.get(relative);
 }else body=readFileSync(file);
 if(file.endsWith('duel-viewer.mjs')){body=body.toString();assert.ok(body.includes('function tick(now){'),'tick instrumentation anchor missing');body=body.replace('function tick(now){','function tick(now){window.__capture?.(now);');}
 res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.webp':'image/webp'})[extension]||'application/octet-stream');res.end(body);
 }catch(error){res.writeHead(404);res.end(String(error));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.KR_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--enable-unsafe-swiftshader','--enable-precise-memory-info']});
const output=`benchmark-work/official-${kind}${kind==='after'?'-'+quality:''}`;
try{
 const page=await browser.newPage({viewport:{width:960,height:640},deviceScaleFactor:1});const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log('FATAL',e.message);});page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text().slice(0,600));});page.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),r.url());});
 const roster=JSON.parse(readFileSync('benchmarks/assets/roster.json','utf8'));
 const cards=roster.map(h=>({id:h.hero+':3',hero:h.hero,stage:3,attack:75,crit:15,skillId:h.skill}));
 const prepare={team:true,phase:'combat',matchId:'benchmark',round:1,selfIndex:0,cards,attempts:[],starter:0};
 await page.addInitScript(({quality})=>{
  localStorage.setItem('kardrune.pvp3d.quality.v1',quality);performance.setResourceTimingBufferSize(5000);
  window.__frames=[];window.__renderStats=[];window.__active=false;let last=0;
  window.__capture=now=>{if(!window.__active){last=0;return;}if(last)window.__frames.push(now-last);last=now;if(window.__frames.length%60===0){const c=document.querySelector('canvas');window.__renderStats.push({at:now,stats:window.kardrunePerformance?.(),width:c?.width,height:c?.height});}};
  addEventListener('message',e=>{if(e.origin===location.origin&&e.data?.type==='combat_ready')window.__readyAt=performance.now();});
 },{quality});
 const url=`http://127.0.0.1:${server.address().port}/idle/combat3d/duel.html?mode=online&embedded=1#${encodeURIComponent(JSON.stringify(prepare))}`;
 await page.goto(url);await page.waitForFunction(()=>window.__readyAt,{},{timeout:240000});console.log('READY',kind,await page.evaluate(()=>window.__readyAt));
 await page.screenshot({path:output+'-start.png'});
 await page.evaluate(async({roster,cards})=>{
  const {TeamBattle}=await import('/idle/combat3d/team-engine.mjs');
  const timings=roster.map(h=>({attack:{duration:2/1.75,impact:(2/1.75)*.45},skill:{duration:Math.max(h.config.duration,h.skillDuration/h.config.rate),impact:h.config.impact}}));
  let game,elapsed=0,round=0,roundOffset=0,skillAt=0,serial=0,events=[],hash=2166136261,accumulator=0,sendAt=0,last=performance.now();
  function newRound(){game=new TeamBattle(roster.map(h=>({hero:h.hero,skill:h.skill,hp:430,attack:75,crit:15})),{cpu:true,officialTeam:true,autoDamage:1,autoInterval:4,initialCharge:2,duration:120,seed:684+round},timings);game.start();roundOffset=elapsed;round++;skillAt=0;}
  function consume(){for(const e of game.drain()){const mapped={...e,id:++serial,time:e.time+roundOffset,...(e.impactAt!=null?{impactAt:e.impactAt+roundOffset,endAt:e.endAt+roundOffset}:{})};if(e.type!=='finish'&&e.type!=='start')events.push(mapped);for(const ch of JSON.stringify(e))hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;}}
  function snapshot(){return {type:'combat_state',protocol:2,team:true,matchId:'benchmark',round:1,selfIndex:0,serverTime:elapsed*1000,time:elapsed,duration:120,state:'running',winner:null,ack:0,cards,players:game.players.map(p=>({...p,action:p.action?{...p.action,time:p.action.time+roundOffset,impactAt:p.action.impactAt+roundOffset,endAt:p.action.endAt+roundOffset}:null,cooldowns:Object.fromEntries(Object.entries(p.cooldowns).map(([k,v])=>[k,v+roundOffset])),available:{skill:true},queueable:{skill:true}})),events:events.splice(0),lastEventId:serial};}
  function step(now){const dt=document.hidden?0:Math.min(1,(now-last)/1000);last=now;accumulator+=dt;while(accumulator>=1/60&&elapsed<120){game.step();elapsed+=1/60;consume();if(game.time>=skillAt){for(let i=0;i<3;i++)game.request(i,'skill');skillAt=game.time+1.25;consume();}if(game.state==='finished')newRound();accumulator-=1/60;}if(elapsed>=sendAt){postMessage(snapshot(),location.origin);sendAt=elapsed+.1;}if(elapsed>=120){window.__active=false;window.__result={elapsed,rounds:round,eventHash:hash.toString(16)};}else requestAnimationFrame(step);}
  newRound();window.__active=true;requestAnimationFrame(step);
 },{roster,cards});
 console.log('RUNNING',kind,'120-second fixture');
 await page.waitForFunction(()=>window.__result,{},{timeout:240000});
 const result=await page.evaluate(()=>({fixture:window.__result,samples:window.__frames,rendererSamples:window.__renderStats,loadMs:window.__readyAt,heapBytes:performance.memory?.usedJSHeapSize??null,downloads:performance.getEntriesByType('resource').map(r=>r.toJSON()),userAgent:navigator.userAgent,renderer:window.kardrunePerformance?.()}));
 await page.screenshot({path:output+'-end.png'});
 const cleanup=[];for(let repeat=0;repeat<2;repeat++){
  cleanup.push(await page.evaluate(async()=>{const fn=window.kardrunePerformance,canvas=document.querySelector('canvas');let contextLost=false;canvas.addEventListener('webglcontextlost',()=>contextLost=true);const before=fn();dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false}));await new Promise(r=>setTimeout(r,200));return {before,after:fn(),contextLost,diagnosticsRemoved:!window.kardrunePerformance};}));
  if(repeat===0){await page.reload();await page.waitForFunction(()=>window.__readyAt,{},{timeout:240000});}
 }
 const report={version:1,kind,quality,source:kind==='before'?tag:'working tree',fixture:result.fixture,metrics:summarize(result.samples),initialLoadMs:result.loadMs,downloads:resources(result.downloads),heapBytes:result.heapBytes,renderer:result.renderer,rendererSamples:result.rendererSamples,rawFrameMs:result.samples,cleanup,errors,userAgent:result.userAgent,viewport:{width:960,height:640,dpr:1},limitations:['Headless desktop Chrome; not evidence of physical mobile performance','No GPU memory or GPU timer samples; wall-clock frame intervals include browser/CPU scheduling','First load uses an empty browser context; loopback server and git text extraction affect initial-load timing']};
 writeFileSync(output+'.json',JSON.stringify(report,null,2));console.log(JSON.stringify({...report,rawFrameMs:undefined,rendererSamples:undefined},null,2));
 assert.equal(result.fixture.eventHash,'79688759');assert.deepEqual(errors,[]);assert.ok(result.samples.length>100);
 for(const c of cleanup){assert.equal(c.after.geometries,0);assert.equal(c.after.textures,0);assert.equal(c.contextLost,true);assert.equal(c.diagnosticsRemoved,true);}
}finally{await browser.close();await new Promise(r=>server.close(r));}
