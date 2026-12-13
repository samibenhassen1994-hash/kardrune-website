import * as T from './vendor/three.module.js';
import {playInitiative} from './d20/initiative.mjs?v=20261213c';
const data=JSON.parse(decodeURIComponent(location.hash.slice(1)));
const scene=new T.Scene(),camera=new T.PerspectiveCamera(38,innerWidth/innerHeight,.1,100);
const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true,alpha:true});
renderer.setClearColor(0x000000,0);renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));fitTable();
scene.add(new T.HemisphereLight(0xd3b5ff,0x382333,2.4));const light=new T.DirectionalLight(0xffd787,3.5);light.position.set(3,6,3);light.castShadow=true;light.shadow.mapSize.set(512,512);scene.add(light);const floor=new T.Mesh(new T.PlaneGeometry(10,10),new T.ShadowMaterial({opacity:.2}));floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const button=document.querySelector('button'),label=document.querySelector('#announcement');let running=false;
const lang=(data.language||localStorage.getItem('idle-language-v1')||navigator.language).split('-')[0];
const words=({it:['Chi sceglie per primo?','Pareggio · rilancio','Scegli per primo','Sceglie prima il rivale'],es:['¿Quién elige primero?','Empate · otra tirada','Eliges primero','El rival elige primero'],de:['Wer wählt zuerst?','Gleichstand · erneut würfeln','Du wählst zuerst','Gegner wählt zuerst'],ja:['先に選ぶのは？','同点・振り直し','あなたが先攻','相手が先攻'],ko:['누가 먼저 선택할까요?','무승부 · 다시 굴리기','먼저 선택하세요','상대가 먼저 선택합니다'],zh:['谁先选牌？','平局 · 重掷','你先选牌','对手先选牌']})[lang]||['Who picks first?','Tie · rolling again','You choose first','Opponent chooses first'];
button.textContent=({it:'Riprova',es:'Reintentar',de:'Erneut versuchen',ja:'再試行',ko:'다시 시도',zh:'重试'})[lang]||'Retry';
const scores=document.createElement('div');
scores.style.cssText='position:absolute;top:24%;left:5%;right:5%;display:flex;justify-content:space-around;pointer-events:none';
for(const side of ['player','opponent']){
 const panel=document.createElement('div'),avatar=new Image(),score=document.createElement('b');
 const id=data[side+'Avatar'],color=side==='player'?'#65cdff':'#ff7979';
 panel.style.cssText='display:flex;align-items:center;gap:8px;padding:4px 12px 4px 4px;background:#100d24db;border-radius:48px;border:2px solid '+color+';color:'+color;
 avatar.src='../assets/assets/idle/avatars/avatar_'+(['player','king','guard','vassal'].includes(id)?id:'player')+'.webp';
 avatar.style.cssText='width:clamp(34px,6vh,60px);aspect-ratio:1;border-radius:50%';
 score.className='roll-score';score.textContent='…';panel.append(avatar,score);scores.append(panel);
}
document.body.append(scores);
async function roll(){
 if(running)return;running=true;button.hidden=true;
 try{
  await playInitiative({...data,scene,camera,renderer,words});
  const winner=data.starter===data.selfIndex;
  label.textContent=words[winner?2:3];scores.children[winner?0:1].style.boxShadow='0 0 20px #ffcb42';
  await new Promise(resolve=>setTimeout(resolve,1200));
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
