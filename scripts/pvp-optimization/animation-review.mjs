// Read-only review of existing baked GLBs. Never rewrites assets.
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(process.env.KR_BROWSER_PACKAGES||'C:/Users/samib/AppData/Local/Temp/kardrune-local-browser/package.json');
const {chromium}=require('playwright-core'),root=resolve('.');
const names=process.argv.slice(2).length?process.argv.slice(2):JSON.parse(readFileSync('scripts/pvp-optimization/animation-report.json')).map(x=>x.name);
const server=createServer((req,res)=>{const pathname=new URL(req.url,'http://local').pathname;if(pathname.endsWith('/animation-review.html')){res.setHeader('content-type','text/html');return res.end('<script type="importmap">{"imports":{"three":"./vendor/three.module.js"}}</script>');}const file=resolve(root,'.'+pathname);if(!file.startsWith(root)||!existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('content-type',['.js','.mjs'].includes(extname(file))?'text/javascript':'application/octet-stream');res.end(readFileSync(file));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.KR_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
mkdirSync('scripts/pvp-optimization/animation-review',{recursive:true});
try {const page=await browser.newPage({viewport:{width:1200,height:800}});
for(const name of names){await page.goto(`http://127.0.0.1:${server.address().port}/idle_flutter/web/combat3d/animation-review.html`);
const report=await page.evaluate(async(name)=>{const T=await import('./vendor/three.module.js'),{GLTFLoader}=await import('./vendor/GLTFLoader.js');
document.body.style='margin:0;background:#202937;color:white;font:12px sans-serif;display:grid;grid-template-columns:repeat(6,200px)';
const g=await new GLTFLoader().loadAsync('optimized/'+name+'.glb'),scene=new T.Scene();scene.background=new T.Color('#202937');scene.add(g.scene);scene.add(new T.HemisphereLight(0xffffff,0x646b85,2.4));const light=new T.DirectionalLight(0xffffff,3);light.position.set(3,5,4);scene.add(light);
// Test Poseidon global correction without changing its baked file.
if(name==='Poseidon')g.scene.rotation.y=Math.PI;
const box=new T.Box3().setFromObject(g.scene),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());const camera=new T.PerspectiveCamera(36,1,.01,10000);camera.position.set(center.x+size.y*.12,center.y+size.y*.08,center.z+size.y*2.15);camera.lookAt(center);const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(200,200);const mixer=new T.AnimationMixer(g.scene),clips=[];
for(const clip of g.animations){const a=mixer.clipAction(clip);a.setLoop(T.LoopOnce,1);a.clampWhenFinished=true;a.play();for(const t of [.2,.5,.8]){mixer.setTime(clip.duration*t);g.scene.updateMatrixWorld(true);renderer.render(scene,camera);const cell=document.createElement('div'),label=document.createElement('div');label.textContent=name+' '+clip.name+' '+t;label.style='height:28px;overflow:hidden';const img=new Image();img.src=renderer.domElement.toDataURL();cell.append(label,img);document.body.append(cell);}a.stop();clips.push({name:clip.name,duration:clip.duration});}renderer.dispose();return {name,clips,framesPerClip:3,poseidonTestYaw:name==='Poseidon'?Math.PI:0};},name);
await page.screenshot({path:`scripts/pvp-optimization/animation-review/${name}.png`,fullPage:true});writeFileSync(`scripts/pvp-optimization/animation-review/${name}.json`,JSON.stringify(report,null,2));console.log(name,report.clips.length);
}}finally{await browser.close();server.close();}
