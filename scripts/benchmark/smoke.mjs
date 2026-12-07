import {createServer} from 'node:http';
import {readFileSync,writeFileSync,existsSync,statSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve,extname,sep} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(process.env.KR_BROWSER_PACKAGES);
const {chromium}=require('playwright-core'),root=resolve('.');
const server=createServer((req,res)=>{
 let pathname=new URL(req.url,'http://local').pathname.replace(/^\/idle\/combat3d\//,'/idle_flutter/web/combat3d/');
 let file=resolve(root,'.'+pathname);if(!file.startsWith(root+sep)){res.writeHead(403);return res.end();}
 if(existsSync(file)&&statSync(file).isDirectory())file+='/index.html';
 if(!existsSync(file)){res.writeHead(404);return res.end();}
 let extension=extname(file);if(extension==='.gz'){res.setHeader('content-encoding','gzip');extension=extname(file.slice(0,-3));}
 res.setHeader('content-type',({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.wasm':'application/wasm','.png':'image/png','.webp':'image/webp'})[extension]||'application/octet-stream');res.end(readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.KR_CHROME,headless:true,args:['--enable-unsafe-swiftshader']});
try{for(const engine of process.argv.slice(2).length?process.argv.slice(2):['three','unity']){
 const page=await browser.newPage({viewport:{width:960,height:640}});
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log(engine,'ERROR',e.message);});page.on('console',m=>{if(m.type()==='error')console.log(engine,m.text().slice(0,600));});
 page.on('response',r=>{if(r.status()>=400)console.log(engine,'HTTP',r.status(),r.url());});
 await page.goto(`${process.env.KR_BENCHMARK_URL||`http://127.0.0.1:${server.address().port}`}/benchmarks/test.html?engine=${engine}&v=20261207b`);
 await page.getByRole('button',{name:'AVVIA TEST'}).waitFor({timeout:180000}).catch(async e=>{await page.screenshot({path:`benchmark-work/${engine}-failed.png`});console.log(await page.locator('#status').textContent());throw e;});
 await page.getByRole('button',{name:'AVVIA TEST'}).click();
 console.log(engine,'started');await page.screenshot({path:`benchmark-work/${engine}-start.png`});
 if(process.env.KR_QUICK==='1'){await page.waitForFunction(()=>parseInt(document.getElementById('clock').textContent,10)<=115,{},{timeout:30000});assert.deepEqual(errors,[]);console.log(engine,'online combat progressing');await page.close();continue;}
 await page.waitForFunction(()=>window.benchmarkResult?.complete,{},{timeout:240000});
 const result=await page.evaluate(()=>window.benchmarkResult);console.log(engine,JSON.stringify(result));
 writeFileSync(`benchmark-work/${engine}-result.json`,JSON.stringify(result,null,2));
 assert.deepEqual(errors,[]);assert.ok(result.metrics.frames>100);assert.ok(result.durationSeconds>=120);assert.equal(result.eventHash,'79688759');
 await page.screenshot({path:`benchmark-work/${engine}.png`});await page.close();
}}finally{await browser.close();server.close();}
