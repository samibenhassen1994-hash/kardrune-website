import * as T from './vendor/three.module.js';
import {playInitiative} from './d20/initiative.mjs';
const data=JSON.parse(decodeURIComponent(location.hash.slice(1)));
const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,innerWidth/innerHeight,.1,100);
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setSize(innerWidth,innerHeight);
scene.add(new T.HemisphereLight(0xb9dbff,0x382333,3));const light=new T.DirectionalLight(0xffe7b5,4);light.position.set(3,6,3);scene.add(light);
const button=document.querySelector('button'),label=document.querySelector('#announcement');let running=false;
button.onclick=async()=>{
 if(running)return;running=true;button.hidden=true;
 try{
  await playInitiative({...data,scene,camera,renderer});
  const winner=data.starter===data.selfIndex;
  label.textContent=winner?'You choose first':'Opponent chooses first';
  await new Promise(resolve=>setTimeout(resolve,700));
  parent.postMessage({type:'combat_ready',matchId:data.matchId,round:data.round},location.origin);
 }catch(error){console.error(error);label.textContent='D20';button.hidden=false;running=false;}
};
// A direct tap unlocks Safari audio before loading the official die.
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
addEventListener('pagehide',()=>renderer.dispose(),{once:true});
