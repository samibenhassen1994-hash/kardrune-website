// Run: npm install --no-save playwright && npx playwright install chromium
//      node scripts/adventure-rotation.browser.mjs
// Layout regression: cover the iframe/host boundary and synthesize device safe areas.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {chromium,devices} from 'playwright';
const repo=path.resolve(import.meta.dirname,'..');
const read=p=>fs.readFileSync(path.join(repo,p),'utf8');
const host=read('idle_flutter/web/index.html').match(/<style>([\s\S]*?)<\/style>/)[1];
const html=read('idle_flutter/web/combat3d/territory.html');
const css=read('idle_flutter/web/combat3d/expedition-hud.css');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  for(const [name,v,h] of [['Pixel 7',[393,851],[930,400]],['iPhone 13',[390,844],[844,390]]]){
   const page=await browser.newPage(devices[name]);
   await page.route('http://layout.test/**',async r=>{
    const f=new URL(r.request().url()).pathname;
    if(f==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${host}</style><body class="adventure-active"><div id="idle-game-frame"><iframe id="world" src="/territory.html" style="border:0;width:100%;height:100%;display:block"></iframe></div>`});
    if(f==='/territory.html')return r.fulfill({contentType:'text/html',body:html.replace(/<script[\s\S]*?<\/script>/g,'')});
    if(f==='/expedition-hud.css')return r.fulfill({contentType:'text/css',body:css});
    return r.fulfill({status:404,body:''});
   });
   await page.setViewportSize({width:v[0],height:v[1]});
   await page.goto('http://layout.test/');
   const frame=page.frames()[1];
   const failures=[];
   for(const [w,height] of [v,h,v]){
    await page.setViewportSize({width:w,height});
    await frame.evaluate(safe=>{
      for(const [k,n] of Object.entries(safe))document.documentElement.style.setProperty('--kr-safe-'+k,n+'px');
    },w>height?{top:26,left:44,right:44,bottom:21}:{top:34,left:0,right:0,bottom:20});
    const result=await frame.evaluate(()=>Object.fromEntries(['canvas','#ribbon','#identity','#hp','#clock','#map'].map(k=>{
      const e=document.querySelector(k),b=e.getBoundingClientRect();return [k,{x:b.x,y:b.y,w:b.width,h:b.height,r:b.right,display:getComputedStyle(e).display}];
    })));
    if(result.canvas.y!==0||result.canvas.w!==w||result.canvas.h!==height)failures.push('canvas '+JSON.stringify(result.canvas));
    if(w>height&&result['#ribbon'].display!=='none')failures.push('large dark landscape ribbon');
    for(const k of ['#identity','#hp','#clock','#map']){
     const b=result[k],safe=w>height?{top:26,left:44,right:44}:{top:34,left:0,right:0};
     if(b.y<safe.top||b.x<safe.left||b.r>w-safe.right||!b.h)failures.push(k+' outside safe area '+JSON.stringify(b));
    }
   }
   console.log(name,failures);
   assert.deepEqual(failures,[]);
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
