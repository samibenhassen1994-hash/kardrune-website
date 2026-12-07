import {createServer} from 'node:http';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(process.env.KR_BROWSER_PACKAGES);
const {chromium}=require('playwright-core');
const root=resolve('.');
const server=createServer((req,res)=>{if(req.url.endsWith('/bake.html')){res.setHeader('content-type','text/html');return res.end('<script type="importmap">{"imports":{"three":"./vendor/three.module.js"}}</script>');}const file=resolve(root,'.'+new URL(req.url,'http://local').pathname);if(!file.startsWith(root)||!existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('content-type',extname(file)==='.mjs'||extname(file)==='.js'?'text/javascript':extname(file)==='.json'?'application/json':'application/octet-stream');res.end(readFileSync(file));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.KR_CHROME,headless:true});
try{
 const page=await browser.newPage();await page.goto(`http://127.0.0.1:${server.address().port}/idle_flutter/web/combat3d/bake.html`);
 const result=await page.evaluate(async()=>{
  const T=await import('./vendor/three.module.js'),{GLTFLoader}=await import('./vendor/GLTFLoader.js');
  const {captureRestRig,retargetMotion,createMotionLibrary}=await import('./motion-library.mjs');
  const {prepareBasicMotions}=await import('./basic-motions.mjs');
  const {resolveProfile,parseProfiles}=await import('./skill-profiles.mjs');
  const {selectPresentationClip}=await import('./presentation-config.mjs');
  const registry=await fetch('skill-registry.json').then(r=>r.json()),catalog=await fetch('motion-catalog.json').then(r=>r.json());registry.motions=catalog.clips;
  const profiles=parseProfiles(registry,await fetch('approved-skill-profiles.json').then(r=>r.text())).profiles,lib=createMotionLibrary();
  const rows=[['sam','SamCombat','N2',3.1],['lira','Lira','N4',3.2],['dren','Dren','E1',3.3],['tor','Tor','N5',3.5],['zeus','ZeusCombat','D1',4.15],['athena','Athena','D4',3.4]],output=[];
  for(const [hero,file,skill,height]of rows){
   const g=await new GLTFLoader().loadAsync('/benchmarks/assets/'+file+'.glb'),rig=captureRestRig(g.scene),mixer=new T.AnimationMixer(g.scene),actions=Object.fromEntries(g.animations.map(c=>[c.name,mixer.clipAction(c)]));
   const config=resolveProfile(registry,profiles,hero,skill),fighter={rig,mixer,actions};
   if(config.motionId){const data=await lib.get(catalog.clips.find(m=>m.id===config.motionId));actions[config.motionId]=mixer.clipAction(retargetMotion(data,rig,config.motionId).clip);}
   const basic=await prepareBasicMotions(fighter,hero,catalog.clips,lib,retargetMotion),clip=selectPresentationClip(actions,registry.skills.find(s=>s.id===skill),config);
   output.push({hero,file,skill,height,config,basic,clip,clips:Object.entries(actions).filter(([id])=>id.startsWith('motion_')).map(([,a])=>T.AnimationClip.toJSON(a.getClip())),attackDuration:actions[basic.attack].getClip().duration,skillDuration:actions[clip].getClip().duration});
  }return output;
 });
 for(const row of result){
  const path='benchmarks/assets/'+row.file+'.glb',bytes=readFileSync(path),jsonLength=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+jsonLength)),binStart=20+jsonLength+8;let bin=bytes.subarray(binStart);
  function accessor(values,size){const pad=(4-bin.length%4)%4,offset=bin.length+pad,data=Buffer.from(new Float32Array(values).buffer);bin=Buffer.concat([bin,Buffer.alloc(pad),data]);const view=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length})-1;return doc.accessors.push({bufferView:view,componentType:5126,count:values.length/size,type:size===1?'SCALAR':size===3?'VEC3':'VEC4',...(size===1?{min:[Math.min(...values)],max:[Math.max(...values)]}:{})})-1;}
  for(const clip of row.clips){const animation={name:clip.name,channels:[],samplers:[]};for(const track of clip.tracks){const split=track.name.lastIndexOf('.'),name=track.name.slice(0,split),property=track.name.slice(split+1),node=doc.nodes.findIndex(n=>n.name?.replace(/\s/g,'_').replace(/[\[\]\.:\/]/g,'')===name);if(node<0)throw Error('Missing bone '+name);const sampler=animation.samplers.push({input:accessor(track.times,1),output:accessor(track.values,property==='quaternion'?4:3),interpolation:'LINEAR'})-1;animation.channels.push({sampler,target:{node,path:{quaternion:'rotation',position:'translation',scale:'scale'}[property]}});}doc.animations.push(animation);}
  doc.buffers[0].byteLength=bin.length;let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);bin=Buffer.concat([bin,Buffer.alloc((4-bin.length%4)%4)]);const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bin.length,8);header.writeUInt32LE(json.length,12);header.write('JSON',16);const bh=Buffer.alloc(8);bh.writeUInt32LE(bin.length);bh.write('BIN\0',4);writeFileSync(path,Buffer.concat([header,json,bh,bin]));delete row.clips;
 }
 writeFileSync('benchmarks/assets/roster.json',JSON.stringify(result,null,2));console.log('Baked identical original retargeted clips for',result.length,'fighters');
}finally{await browser.close();server.close();}
