import * as T from './vendor/three.module.js';
import {playInitiative} from './d20/initiative.mjs?v=20261212a';
const data=JSON.parse(decodeURIComponent(location.hash.slice(1)));
const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,innerWidth/innerHeight,.1,100);
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,alpha:true});
renderer.setClearColor(0x000000,0);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));fitTable();
scene.add(new T.HemisphereLight(0xd3b5ff,0x382333,2.4));const light=new T.DirectionalLight(0xffd787,3.5);light.position.set(3,6,3);light.castShadow=true;light.shadow.mapSize.set(512,512);scene.add(light);const floor=new T.Mesh(new T.PlaneGeometry(10,10),new T.ShadowMaterial({opacity:.2}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const button=document.querySelector('button'),label=document.querySelector('#announcement');let running=false;
async function roll(){
 if(running)return;running=true;button.hidden=true;
 try{
  await playInitiative({...data,scene,camera,renderer});
  const winner=data.starter===data.selfIndex;
  label.textContent=winner?'You choose first':'Opponent chooses first';
  await new Promise(resolve=>setTimeout(resolve,700));
  parent.postMessage({type:'combat_ready',matchId:data.matchId,round:data.round},location.origin);
 }catch(error){console.error(error);label.textContent='D20';button.hidden=false;running=false;}
};
// Start without a gesture; audio is best-effort under browser autoplay policy.
// The button is only a retry control if loading fails.
button.onclick=roll;
void roll();
function fitTable(){const w=Math.min(innerWidth,innerHeight*4/3),h=w*3/4;const canvas=renderer.domElement;canvas.style.position='absolute';canvas.style.left=((innerWidth-w)/2)+'px';canvas.style.top=((innerHeight-h)/2)+'px';camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);}
addEventListener('resize',fitTable);
addEventListener('pagehide',()=>renderer.dispose(),{once:true});
