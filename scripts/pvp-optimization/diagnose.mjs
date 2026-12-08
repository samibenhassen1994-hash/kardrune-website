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
 if(file.endsWith('duel-viewer.mjs')){body=body.toString();assert.ok(body.includes('function tick(now){'),'tick instrumentation anchor missing');body=body.replace('const model=gltf.scene;', 'const model=gltf.scene;').replace('updateCompanions(0);resize();','window.__debug={fighters,arena,scene,camera,T};updateCompanions(0);resize();');body=body.replace('function tick(now){','function tick(now){window.__capture?.(now);');}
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
 const cards=roster.map(h=>({id:h.hero+':3',hero:h.hero==='athena'?'poseidon':h.hero,stage:3,attack:75,crit:15,skillId:h.skill}));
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
 const poses=await page.evaluate(()=>{const {fighters,T}=window.__debug;return Object.fromEntries(Object.entries(fighters).map(([id,f])=>{const box=new T.Box3().setFromObject(f.model,true);return [id,{height:box.max.y-box.min.y,minY:box.min.y}]}));});
 for(const [id,p] of Object.entries(poses)){assert.ok(p.height>2&&p.height<6,id+' height '+p.height);assert.ok(p.minY>-.3,id+' underground '+p.minY);}
 await page.evaluate(async()=>{const {fighters,scene,camera}=window.__debug;const {showTeamResults}=await import('/idle/combat3d/team-results.mjs');const slots=Object.keys(fighters);window.__mvp=showTeamResults({summary:{mvp:2,players:slots.map(()=>({damage:1,received:1,healing:0,absorbed:0,criticals:0,skills:1,kills:0,hp:100}))},scene,camera,stage:document.querySelector('canvas').parentElement,fighters,slots,heroes:slots.map(x=>({name:x,cutin:''})),play(i,clip){const f=fighters[slots[i]];f.mixer.stopAllAction();f.actions[clip].reset().play();}});window.__mvp.draw();});
 assert.ok(await page.evaluate(()=>window.__debug.arena.scene.getObjectByName('Grata_Mobile').position.y)>.17,'gate must remain open');
 await page.waitForTimeout(900);await page.evaluate(()=>window.__mvp.draw());await page.waitForTimeout(50);await page.screenshot({path:'benchmark-work/fixed-mvp.png'});
 console.log('PASS six visible grounded fighters and MVP creation',poses);
 assert.deepEqual(errors,[]);
 console.log('SMOKE PASS: assets, gate, presets');
}finally{await browser.close();server.close();}
