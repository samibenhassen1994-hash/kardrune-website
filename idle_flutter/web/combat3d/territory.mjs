import {bindMovementInput} from './territory-input.mjs?v=1';
import {createKardruneSky} from './kardrune-cielo.mjs?v=1';
import {adventureLanguage} from './adventure-language.mjs?v=22';
import {explorationMap} from './exploration-map.mjs?v=22';
import './zone.mjs?v=22';
import {roomUI} from './territory-social.mjs?v=29';
import {extractionUI} from './extraction.mjs?v=26';

import {captureChestFootFloor,chestMotionTime} from './chest-motion.mjs?v=32';
import {chestRewards,potionLabel} from './chest-rewards.mjs?v=25';
import {showRoyalFanfare} from './royal-fanfare-overlay.mjs?v=2';
import {diagnostics} from './territory-net.mjs';
import {crowd,connect} from './territory-live.mjs?v=32';
import {exitPoint} from './territory-session.mjs?v=23';
import {clone} from './vendor/SkeletonUtils.js';
import {nearby,interact,sessionAttackFactor,usePotion} from './territory-session.mjs?v=23';
import {territoryEffects,mage} from './territory-fx.mjs?v=7';
import * as T from './vendor/three.module.js';
import {createOptimizedLoader} from './optimized-loader.mjs';
import {createLoadingScreen} from './loading-screen.mjs?v=20261213d';
import {captureRestRig,retargetMotion} from './motion-library.mjs?v=20261208b';
import {orcType} from './territory-orc.mjs?v=2';
import {Territory,radius} from './territory-engine.mjs?v=25';

const $=id=>document.getElementById(id);
const card=JSON.parse(decodeURIComponent(location.hash.slice(1)));
const lang=(card.language||navigator.language||'en').split('-')[0];
const t=adventureLanguage(lang);
document.documentElement.lang=lang;
document.title='KardRune · '+t.hero(card.hero);
$('resetView').setAttribute('aria-label',t.camera);
const loading=createLoadingScreen(lang);
const audio=window.territoryAudio;
const abort=new AbortController();
const json=async url=>(await fetch(url,{signal:abort.signal})).json();

if(card.live?.ticket)history.replaceState(null,'',location.pathname+location.search);
const id=({athena:'atena',hades:'ade'})[card.hero]||card.hero;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,1,.1,180);
const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
const loader=createOptimizedLoader(renderer,abort.signal);
let raf,resizeFrame=0,viewWidth=0,viewHeight=0;
const host=window.frameElement,owner=host?.ownerDocument.defaultView??window;
const installedIPhone=/iPhone|iPod/.test(owner.navigator.userAgent)&&(
 owner.navigator.standalone===true||owner.matchMedia('(display-mode: standalone)').matches||
 owner.matchMedia('(display-mode: fullscreen)').matches
);
function resize(){
 resizeFrame=0;
 // Check the actual iframe/canvas box, not a possibly stale rotated viewport.
 const w=canvas.clientWidth,h=canvas.clientHeight;
 const style=host&&owner.getComputedStyle(host);
 for(const side of ['top','right','bottom','left']){
  const key='--kr-safe-'+side;
  const reported=style?.getPropertyValue(key).trim()||'';
  // iOS Home Screen apps can return a zero/stale inset after rotation while
  // the status bar still covers the scene. Move the HUD, not the canvas.
  const value=side==='top'&&installedIPhone&&w>0&&h>=w
   ? `max(76px, ${reported||'env(safe-area-inset-top, 0px)'})`
   : reported;
  const root=document.documentElement.style;
  if(value!==root.getPropertyValue(key)){
   if(value)root.setProperty(key,value);
   else root.removeProperty(key);
  }
 }
 if(!w||!h||(w===viewWidth&&h===viewHeight))return;
 viewWidth=w;viewHeight=h;
 camera.aspect=w/h;camera.updateProjectionMatrix();
 const ratio=Math.min(devicePixelRatio,1.65,Math.sqrt(1300000/(w*h)));
 if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);
 renderer.setSize(w,h,false);
}
function queueResize(){
 if(!resizeFrame)resizeFrame=requestAnimationFrame(resize);
}
resize();
const observer=new ResizeObserver(queueResize);
observer.observe(canvas);
addEventListener('resize',queueResize,{signal:abort.signal});
window.visualViewport?.addEventListener('resize',queueResize,{signal:abort.signal});
if(owner!==window)owner.visualViewport?.addEventListener('resize',queueResize,{signal:abort.signal});
screen.orientation?.addEventListener?.('change',queueResize,{signal:abort.signal});
renderer.toneMapping=T.NeutralToneMapping;
renderer.toneMappingExposure=1.28;
scene.background=new T.Color(0x95dfff);
scene.add(new T.HemisphereLight(0xe1f6ff,0xa9b8ff,2.25));
const sun=new T.DirectionalLight(0xfff1e7,2.35);sun.position.set(-6,10,5);scene.add(sun);
const pad=$('pad'),skill=$('skill');
$('restart').onclick=()=>location.reload();
function ring(r,color){
 const o=new T.Mesh(new T.RingGeometry(r-.055,r,80),new T.MeshBasicMaterial({color,transparent:true,opacity:.87,depthWrite:false,side:T.DoubleSide}));
 o.rotation.x=-Math.PI/2;o.position.y=.065;scene.add(o);return o;
}
// One shared diffuse ramp, no outline mesh or extra render pass.
const ramp=new T.DataTexture(new Uint8Array([42,102,200,200]),4,1,T.RedFormat);
ramp.needsUpdate=true;
const toonCache=new WeakMap();
function toon(m){
 if(!m.isMeshStandardMaterial||m.transparent||m.emissiveMap)return m;
 if(!toonCache.has(m)){
  const mat=new T.MeshToonMaterial({
   map:m.map,color:m.color.clone().multiplyScalar(1.30),gradientMap:ramp,
   alphaTest:m.alphaTest,alphaMap:m.alphaMap,side:m.side,vertexColors:m.vertexColors,
   normalMap:m.normalMap,normalScale:m.normalScale,emissive:m.emissive,emissiveIntensity:m.emissiveIntensity
  });
  toonCache.set(m,mat);
 }
 return toonCache.get(m);
}
function place(body,height,character=true){
 if(character)body.traverse(o=>{
  if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(toon):toon(o.material);
 });
 const box=new T.Box3().setFromObject(body,true),group=new T.Group();
 const s=height/(box.max.y-box.min.y);
 group.scale.setScalar(s);group.add(body);group.position.y=-box.min.y*s;
 const root=new T.Group();root.add(group);scene.add(root);return root;
}
const homePitch=.37;
let sky;
let yaw=0,pitch=homePitch,zoom=1;
const fingers=new Map();
function zoomBy(factor){zoom=T.MathUtils.clamp(zoom*factor,.36,2);}
$('resetView').onclick=()=>{yaw=0;pitch=homePitch;zoom=1;fingers.clear();};
canvas.onpointerdown=e=>{
 if(fingers.size>=2||e.button!==0)return;
 canvas.setPointerCapture(e.pointerId);
 fingers.set(e.pointerId,e);
};
canvas.onpointermove=e=>{
 const prev=fingers.get(e.pointerId);
 if(!prev)return;
 if(fingers.size===2){
  const [a,b]=fingers.values(),other=a===prev?b:a;
  const span=p=>Math.max(12,Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY));
  zoomBy(span(prev)/span(e));
 }else{
  yaw-=(e.clientX-prev.clientX)*.008;
  pitch=T.MathUtils.clamp(pitch+(e.clientY-prev.clientY)*.005,0,Math.PI/2-.01);
 }
 fingers.set(e.pointerId,e);
};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>fingers.delete(e.pointerId);
addEventListener('blur',()=>fingers.clear());
canvas.addEventListener('wheel',e=>{
 e.preventDefault();
 const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?viewHeight:1);
 zoomBy(Math.exp(T.MathUtils.clamp(pixels*.0015,-.35,.35)));
},{passive:false});
// Scenery only. Mirror the baked border into a meadow, then fade into distant ridges.
function landscape(ground){
 const geometry=new T.BufferGeometry(),vertices=[],colors=[],indices=[];
 const rings=[29.92,30,33,36,41,49,58,66,74,89,112,150];
 const steps=32,stride=steps*4;
 const grass=new T.Color(0x88af60),pine=new T.Color(0x366c61),ridge=new T.Color(0x648da2),far=new T.Color(0xb5dce2);
 const tint=new T.Color();
 for(const [row,r] of rings.entries()){
  for(let k=0;k<stride;k++){
   const u=2*(k%steps)/steps-1,side=Math.floor(k/steps);
   const x=r*[u,1,-u,-1][side],z=r*[-1,u,1,-u][side];
   const wave=.5+.24*Math.sin(x*.19+z*.13)+.17*Math.cos(z*.27-x*.11)+.09*Math.sin(x*.67+z*.43);
   // Keep the entire camera orbit clear even at maximum zoom.
   const y=[-.025,-.012,-.08,-.22,-.5,-1,-1.4,1+3*wave,1+2*wave,3+7*wave,4+10*wave,0][row];
   vertices.push(x,y,z);
   tint.copy(grass).lerp(pine,Math.min(1,Math.max(0,(r-36)/27))*.78+.2*wave)
    .lerp(ridge,Math.min(1,Math.max(0,(r-64)/22))).lerp(far,Math.max(0,(r-86)/64));
   colors.push(tint.r,tint.g,tint.b);
   if(row){
    const a=(row-1)*stride+k,b=(row-1)*stride+(k+1)%stride;
    indices.push(a,b,a+stride,b,b+stride,a+stride);
   }
  }
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setIndex(indices);
 const material=new T.ShaderMaterial({
  uniforms:{terrain:{value:ground.material.map}},vertexColors:true,toneMapped:false,
  vertexShader:`
   varying vec2 coord;
   varying vec3 meadow;
   void main(){
    coord=position.xz;
    meadow=color;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`
   uniform sampler2D terrain;
   varying vec2 coord;
   varying vec3 meadow;
   void main(){
    vec2 uv=coord/60.+.5;
    uv=1.-abs(1.-abs(uv));
    float edge=max(abs(coord.x),abs(coord.y));
    vec3 base=texture2D(terrain,uv).rgb;
    gl_FragColor=vec4(mix(base,meadow,smoothstep(33.,38.,edge)),1.);
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Adventure panorama';
 return mesh;
}
function enemyMotion(model,clips){
 const mixer=new T.AnimationMixer(model);
 let last=null,previous=0;
 return (action,time)=>{
  if(last===action){if(action)mixer.update(time-previous);previous=time;return;}
  previous=time;last=action;mixer.stopAllAction();mixer.time=0;
  if(!action)return;
  const duration=action.endAt-action.time;
  clips.forEach((clip,j)=>{
   const at=j?duration*.34:0;
   mixer.clipAction(clip).reset().setLoop(T.LoopOnce,1)
    .setDuration(clips.length===1?duration:j?duration-at:duration*.34)
    .startAt(at).play();
  });
  mixer.update(time-action.time);
 };

}
async function run(){
 loading.set(8);
 const [map,manifest,registry,runData,strike]=await Promise.all(['kardrune-territorio-hq.json','optimized/manifest.json','skill-registry.json','motions/motion_79ff04ba971e2027ae71.json','motions/motion_79ff71d728086adeca5d.json'].map(json));
 const presentation=registry.skills.find(s=>s.id===card.skillId)?.presentation;
 audio.configure(registry,presentation,mage(card.hero));
 const profile=navigator.deviceMemory<=3||navigator.hardwareConcurrency<=2?2:matchMedia('(pointer:coarse)').matches?1:0;
 map.asset='kardrune-territorio-v2-'+profile+'.glb';
 sky=createKardruneSky(T,scene,{camera,cycleSeconds:180,cloudCount:[12,8,4][profile]});
 function renderWorld(dt){
  sky.update(dt,camera);
  renderer.render(scene,camera);
 }
 const orcPromise=loader.load('orc-warrior.glb').catch(()=>null);
 loading.set(26);
 const [world,asset,wolf,slime,skeleton,foe,...treasure]=await Promise.all([loader.load(map.asset),loader.load(manifest.heroes[id].url),loader.load('enemy_wolf_with_animation.glb'),loader.load('melma-runica-animata.glb'),loader.load('scheletro-guardiano-rig.glb'),loader.load('territory-raider.glb'),...map.chestAssets.map(a=>loader.load(a.file))]);
 const orcAsset=await orcPromise;
 const game=new Territory(map,{...card,orcBoss:!!orcAsset},{live:!!card.live?.ticket}),hero=game.players[0];
 const boss=game.players.find(p=>p.type===orcType);
 if(boss&&card.live?.ticket)boss.available=false;
 loading.set(72);
 // V2 contains baked lighting. Only the obstacles need the sight-line shader.
 const focusDepth={value:8},obstacles=new Map();
 world.scene.traverse(o=>{
  if(!o.isMesh)return;
  o.material.toneMapped=false;
  if(!/^(Bosco|Rovine|Rocce)/.test(o.name))return;
  const source=o.material;
  if(obstacles.has(source)){o.material=obstacles.get(source);return;}
  o.material=source.clone();
  obstacles.set(source,o.material);
  o.material.onBeforeCompile=shader=>{
   shader.uniforms.focusDepth=focusDepth;
   const varying='varying vec3 krView;\n';
   shader.vertexShader=varying+shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nkrView = -mvPosition.xyz;');
   shader.fragmentShader=varying+'uniform float focusDepth;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
    #include <clipping_planes_fragment>
    if(krView.z < focusDepth-1.0 && dot(krView.xy,krView.xy)<5.4) discard;
   `);
  };
 });
 const ground=world.scene.getObjectByName('Suolo');
 if(ground?.material?.map){
  const panorama=landscape(ground);
  world.scene.add(panorama);
  abort.signal.addEventListener('abort',()=>{
   panorama.geometry.dispose();
   panorama.material.dispose();
  },{once:true});
 }
 scene.add(world.scene);
 const body=asset.scene,root=place(body,map.referenceCharacterHeightM);
 const mixer=new T.AnimationMixer(body);
 const clips=Object.fromEntries(asset.animations.map(c=>[c.name,c]));
 const rigHero=captureRestRig(body,{restoreBind:false});
 const runClip=retargetMotion(runData,rigHero,'Running').clip;
 const chestFootLift=captureChestFootFloor(root,rigHero,body,new T.Vector3());
 let chestGrounding=0;
 let openingClip;
 // Optional cosmetic asset: never put it on the critical loading path.
 json('adventure-chest-open.json').then(data=>{
  if(!abort.signal.aborted){
   openingClip=retargetMotion(data,rigHero,'ChestOpen').clip;
  }
 }).catch(()=>{});
 const idle=clips.Idle||clips.Waiting,attack=clips.Attack||clips.Heavy_Hammer_Swing||clips.Cast2;
 const cast=clips[card.skillId]||clips.DivineJudgment||clips.ShadowPact||clips.Charged_Axe_Chop||clips.HealingLight||clips.WarFury||clips.Cast3||clips.SpiritBond||clips.FlowerDance||attack;
 let current;
 function play(clip,loop=true,seconds=.9){
  if(current?.getClip()===clip)return current;
  current?.fadeOut(.12);
  current=mixer.clipAction(clip).reset().setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);
  current.clampWhenFinished=!loop;current.timeScale=loop?1:clip.duration/seconds;
  current.fadeIn(.12).play();
  return current;
 }
 const circle=ring(radius,0x278aff);
 const actors=[root],labels=[null],markers=[ring(.43,0x65edff)];
 const models=[wolf,slime,skeleton,foe,orcAsset];
 const boxes=game.chests.map(c=>{
  const model=treasure[Number(c.gold)],body=clone(model.scene),obj=place(body,.82,false);
  obj.rotation.y=Math.PI;obj.position.x=c.x;obj.position.z=c.z;
  const mixer=new T.AnimationMixer(body);
  const clip=mixer.clipAction(T.AnimationClip.findByName(model.animations,'Apri'));
  clip.clampWhenFinished=true;clip.setLoop(T.LoopOnce,1);
  return {mixer,clip};
 });
 const contestNames=({
  it:['Forziere conteso','Apri il forziere','Forziere conquistato'],
  en:['Contested chest','Open the chest','Chest claimed'],
  es:['Cofre disputado','Abrir el cofre','Cofre reclamado'],
  de:['Umkämpfte Truhe','Truhe öffnen','Truhe erobert'],
  ja:['争奪宝箱','宝箱を開ける','宝箱獲得'],
  ko:['경쟁 상자','상자 열기','상자 획득'],
  zh:['争夺宝箱','打开宝箱','宝箱已被夺取']
 })[lang]||['Contested chest','Open the chest','Chest claimed'];
 const contestPin=document.createElement('i'),contestNotice=document.createElement('output');
 contestPin.id='contested-pin';contestPin.hidden=true;contestPin.title=contestNames[0];
 $('map').append(contestPin);
 contestNotice.id='contested-notice';contestNotice.hidden=true;contestNotice.setAttribute('aria-live','polite');document.body.append(contestNotice);
 let royal,royalLid,contestSeen=false,royalFinished=false,contestPhase=-1,noticeTimer;
 function contestPrompt(text){
  clearTimeout(noticeTimer);contestNotice.textContent=text;contestNotice.hidden=false;
  noticeTimer=setTimeout(()=>{contestNotice.hidden=true;},4200);
 }
 function tickRoyal(dt){
  const c=game.contest;
  if(!c)return;
  if(!contestSeen){
   contestSeen=true;
   if(c[0]!==2){
    showRoyalFanfare(lang,contestNames[0],card.reducedMotion===true);
    audio.play('royal-fanfare',.75,()=>game.state==='running');
   }
   // The Meshy asset stays out of the initial Adventure download.
   loader.load('./forziere-reale.glb?v=1').then(({scene:body})=>{
    if(abort.signal.aborted)return;
    const lid=body.getObjectByName('Coperchio_e_serratura');
    if(lid){
     royalLid=new T.Group();royalLid.position.set(0,-.12,-.34);
     body.add(royalLid);body.updateMatrixWorld(true);royalLid.attach(lid);
    }
    royal=place(body,1,false);royal.rotation.y=Math.PI;
   }).catch(()=>{
    if(!abort.signal.aborted){royal=place(clone(treasure[1].scene),1,false);royal.rotation.y=Math.PI;}
   });
  }
  if(contestPhase!==c[0]){
   if(c[0]===2&&contestPhase>=0&&c[3]!==game.contestSelf)contestPrompt(contestNames[2]);
   contestPhase=c[0];contestPin.hidden=c[0]===2;
  }
  if(royalLid&&c[0]===2&&!royalFinished){
   royalLid.rotation.x=Math.max(-1.28,royalLid.rotation.x-dt*4.4);
   royalFinished=royalLid.rotation.x===-1.28;
  }
 }
 function contestAction(hero){
  const c=game.contest;
  return !!c&&hero.hp>0&&Math.hypot(hero.x,hero.z)<=2.15&&(c[0]===0||c[0]===1&&c[1]===game.contestSelf);
 }
 const open=$('open'),xp=$('xp'),reward=$('reward');
 const controls=$('combat-controls'),attackButton=$('attack'),autoAttack=$('autoAttack');
 const attackTimer=attackButton.querySelector('.attack-timer'),skillCaption=skill.querySelector('.skill-caption');
 const autoState=autoAttack.querySelector('.auto-state');
 const potion=$('hp-potion'),potionCount=potion.querySelector('span'),potionName=potionLabel(lang);
 let displayedPotions=-1;
 potion.hidden=false;
 potion.title=potionName+' (+25% HP)';
 potion.setAttribute('aria-label',potionName+': 0');
 potion.onclick=()=>{if(link)link.command('potion');else usePotion(game);};
 function updatePotion(){
  const count=game.potions??0;
  if(displayedPotions!==count){
   displayedPotions=count;potionCount.textContent=count;
   potion.setAttribute('aria-label',potionName+': '+count);
  }
  const disabled=!count||!hero.hp||hero.hp>=hero.maxHp||game.state!=='running';
  if(potion.disabled!==disabled)potion.disabled=disabled;
 }

 const slotName=({it:'Abilità istantanea',es:'Habilidad instantánea',de:'Sofortfähigkeit',ja:'即時スキル',ko:'즉시 스킬',zh:'瞬发技能'})[lang]||'Instant skill';
 controls.querySelectorAll('.instant-slot').forEach((slot,i)=>slot.setAttribute('aria-label',slotName+' '+(i+1)));
 const attackLabel=({it:'Attacca',es:'Atacar',de:'Angriff',ja:'攻撃',ko:'공격',zh:'攻击'})[lang]||'Attack';
 const skillLabel=({it:'Abilità',es:'Habilidad',de:'Skill',ja:'スキル',ko:'스킬',zh:'技能'})[lang]||'Skill';
 const onOff=({it:['Attivo','Disattivo'],es:['Sí','No'],de:['An','Aus'],ja:['オン','オフ'],ko:['켜짐','꺼짐'],zh:['开','关']})[lang]||['On','Off'];
 const autoKey='kardrune-adventure-auto-attack';
 try{game.setAutoAttack(localStorage.getItem(autoKey)!=='off');}catch{}
 function showAuto(){
  autoState.textContent=onOff[game.autoAttack?0:1];
  autoAttack.setAttribute('aria-pressed',String(game.autoAttack));
 }
 showAuto();
 attackButton.setAttribute('aria-label',attackLabel);
 attackButton.title=attackLabel;
 skill.setAttribute('aria-label',card.skillName);
 skill.title=card.skillName;
 autoAttack.onclick=()=>{
  game.setAutoAttack(!game.autoAttack);
  try{localStorage.setItem(autoKey,game.autoAttack?'on':'off');}catch{}
  showAuto();
  link?.command('autoAttack',{enabled:game.autoAttack});
 };
 attackButton.onclick=()=>{if(link)link.command('attack');else game.manualAttack();};


 const words=({it:['Estrazione','Prova · nessun accredito','Bottino perso','Bottino accreditato','Connessione o accredito da verificare'],es:['Extracción','Práctica · sin premio','Botín perdido','Botín recibido','Verifica la conexión y el saldo'],de:['Ausgang','Übung · ohne Gewinn','Beute verloren','Beute erhalten','Verbindung und Guthaben prüfen'],ja:['脱出','練習・報酬なし','戦利品を失った','報酬獲得','接続と残高を確認'],ko:['탈출','연습 · 보상 없음','전리품 손실','보상 획득','연결 및 잔액 확인'],zh:['撤离','练习 · 无奖励','战利品丢失','已领取','检查连接和余额']})[lang]||['Extract','Practice · no payout','Loot lost','Loot received','Check connection and balance'];

 const rewards=chestRewards(lang,card.live?.ticket?null:words[1],audio,card.reducedMotion===true);
 open.onclick=()=>{
  if(game.opening)return;
  if(contestAction(hero)){if(game.contest[0]===0)link?.command('contestOpen');return;}
  audio.prepareChest();
  if(link)link.command('open');else interact(game);
 };
 const names=({it:['Lupo','Melma','Scheletro','Goblin','Apri'],es:['Lobo','Limo','Esqueleto','Goblin','Abrir'],de:['Wolf','Schleim','Skelett','Goblin','Öffnen'],ja:['狼','スライム','骸骨','ゴブリン','開く'],ko:['늑대','슬라임','해골','고블린','열기'],zh:['狼','史莱姆','骷髅','哥布林','打开']})[lang]||['Wolf','Slime','Skeleton','Goblin','Open'];
 const motions=[null],heights=[1.15,.85,1.75,1.25,2.52];
 const areaMarker=boss?ring(3.75,0xff682f):null;
 if(areaMarker)areaMarker.visible=false;
 const bossName=({it:'Orco guerriero',es:'Orco guerrero',de:'Orkkrieger',ja:'オーク戦士',ko:'오크 전사',zh:'兽人战士'})[lang]||'Orc Warrior';
 for(const enemy of game.players.slice(1)){
  const index=enemy.type,model=models[index];
  // The Orc is unique. Cloning this FBX-derived skin rebinds its 0.01-scale rig
  // in the wrong space once place() adds another parent, inflating it 100x.
  const body=index===orcType?model.scene:clone(model.scene);
  if(index===orcType)body.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;});
  const clip=n=>T.AnimationClip.findByName(model.animations,n);
  if(index===orcType){
   const mixer=new T.AnimationMixer(body);
   let playing=null,key='';
   motions.push((q,dt)=>{
    const a=q.action,dead=q.deadAt!=null;
    const name=dead?'Death':a?.kind==='orcArea'?'Area':a?.kind==='orcSingle'?'Single':q.walking?(q.state==='return'?'Walk':'Run'):'Idle';
    const next=dead?'dead':a?name+':'+a.time:name,once=Boolean(a||dead);
    if(key!==next){
     key=next;playing?.fadeOut(.09);
     playing=mixer.clipAction(clip(name)).reset().setLoop(once?T.LoopOnce:T.LoopRepeat,once?1:Infinity);
     playing.clampWhenFinished=once;
     if(a)playing.setDuration(a.endAt-a.time);
     playing.fadeIn(.09).play();
    }
    if(once){
     const phase=a?(game.time-a.time)/(a.endAt-a.time):(game.time-q.deadAt)/3;
     playing.setEffectiveTimeScale(0);
     playing.time=T.MathUtils.clamp(phase,0,.999)*playing.getClip().duration;
    }
    mixer.update(dt);
   });
  }else{
   const rig=index===2?captureRestRig(body):null;
   const strikes=index===0?[clip('wolf_jump_start'),clip('wolf_jump_end')]:index===1?[clip('Attacco')]:index===2?[retargetMotion(strike,rig,'Strike').clip]:[clip('Charged_Upward_Slash')];
   const walk=index===0?clip('cat_walk'):index===2?retargetMotion(runData,rig,'Run').clip:index===3?clip('Running'):null;
   const animate=enemyMotion(body,strikes),walker=new T.AnimationMixer(body),cycle=walk&&walker.clipAction(walk);
   motions.push((q,dt)=>{
    if(q.action)cycle?.stop();
    animate(q.action,game.time);
    if(!q.action&&cycle){
     if(q.walking){cycle.play();walker.update(dt*(q.state==='patrol'?.46:1));}else cycle.stop();
    }
   });
  }
  const obj=place(body,heights[index]);
  obj.position.set(enemy.x,0,enemy.z);actors.push(obj);
  const mark=ring(.47,0xff684e);mark.position.set(enemy.x,.06,enemy.z);markers.push(mark);
  const label=document.createElement('div');label.className='enemy';label.innerHTML='<em></em><b></b><span></span>';document.body.append(label);labels.push(label);
 }
 const champion=registry.characters.find(c=>c.id===card.hero);
 const fx=presentation?await territoryEffects(scene,camera,renderer,presentation,actors,{...champion,name:t.hero(card.hero)},card).catch(console.error):null;
 const skillArt='url('+champion.cutin+')';
 skill.style.setProperty('--skill-art',skillArt);
 $('portrait').style.backgroundImage=skillArt;
 let link=null;
 const castSkill=()=>link?link.command('skill'):game.useSkill();
 const input=bindMovementInput({frame:window,doc:document,pad,stick:$('stick'),
  stop:()=>link?.stop(),skill:castSkill});
 const ui=roomUI(lang,!!card.live?.ticket,input.reset);
 ui.portrait=hero=>registry.characters.find(c=>c.id===hero)?.cutin;
 ui.skill=id=>card.skillNames?.[id]||registry.skills.find(s=>s.id===id)?.name;
 const aim=new T.Object3D();actors.push(aim);
 if(card.live?.ticket){ring(10,0xff4754);$('map').classList.add('pvp');}
 const others=crowd({ui,loader,manifest,place,scene,runData,camera,ring,asset,id,actors,registry,renderer});
 const exit=ring(exitPoint.radius,0x52ffb2);
 exit.position.set(exitPoint.x,.12,exitPoint.z);
 const beacon=new T.Mesh(new T.CylinderGeometry(1.48,1.48,3,32,1,true),new T.MeshBasicMaterial({transparent:true,opacity:.18,color:0x58ffbc,depthWrite:false,side:T.DoubleSide}));
 beacon.position.set(exitPoint.x,1.5,exitPoint.z);scene.add(beacon);
 $('exit').style.left=(exitPoint.x+30)/.6+'%';$('exit').style.top=(30-exitPoint.z)/.6+'%';
 $('signal').textContent='⇧ '+words[0]+' · '+(card.live?.ticket?t.live:words[1]);
 const atlas=explorationMap(game,lang);
 skill.onclick=castSkill;
 const projected=new T.Vector3();
 function project(obj,h){
  projected.copy(obj.position);projected.y+=h;projected.project(camera);
  return [(1+projected.x)*viewWidth/2,(1-projected.y)*viewHeight/2];
 }
 let victory=clips.Victory||clips.Celebration||clips.Win;
 if(!victory)json('motions/motion_c3a52f5a5d1a0a2ccfa3.json')
  .then(data=>{victory=retargetMotion(data,rigHero,'Victory').clip;}).catch(console.warn);
 const extraction=extractionUI(lang,words,card,game,()=>{
  if(victory)mixer.clipAction(victory);
 });
 function celebrate(lost=false){
  document.body.classList.add('won');
  for(const child of scene.children)if(child!==sky.root&&child!==root&&child!==world.scene&&!child.isLight)child.visible=false;
  root.rotation.y=0;
  play(lost?(clips.Defeat||clips.Dead||idle):(victory||idle),false);
  current.timeScale=1;
  const start=performance.now();
  function pose(now){
   const elapsed=(now-start)/1000;
   const dt=Math.min(.06,(now-last)/1000);mixer.update(dt);last=now;
   const wide=viewHeight<=500;
   const distance=(wide?3.9:4.7)+.75*Math.exp(-elapsed*3);
   camera.position.set(root.position.x,1.65,root.position.z+distance);
   camera.lookAt(root.position.x,.9,root.position.z);
   camera.setViewOffset(viewWidth,viewHeight,wide?viewWidth*.28:0,wide?0:viewHeight*.205,viewWidth,viewHeight);
   focusDepth.value=distance;
   renderWorld(dt);
   if(elapsed<Math.max(3,victory?.duration||0))raf=requestAnimationFrame(pose);
  }
  raf=requestAnimationFrame(pose);
 }
 let last=0;
 $('champName').textContent=t.hero(card.hero).toUpperCase();
 const banner=document.createElement('kardrune-zone');
 document.body.append(banner);
 let lastZone=false;
 const stats=diagnostics($('network'));
 function frame(now){
  const dt=last?Math.min(.06,(now-last)/1000):0;last=now;
  const [right,forward]=input.vector();
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const dx=right*cos+forward*sin,dz=forward*cos-right*sin;
  const oldX=hero.x,oldZ=hero.z;
  if(link)link.step(dx,dz,dt,now);
  else {game.move(dx,dz,dt);game.advance(dt);}
  extraction.update(!!link);atlas.update();updatePotion();
  const bag=game.loot;
  const balance='◆ '+bag.shards+'   🔑 🟢 '+bag.green+'  🔵 '+bag.blue+'  🔴 '+bag.red;

  // Network interpolation can continue correcting a stopped player.
  const moving=(dx!==0||dz!==0)&&Math.hypot(hero.x-oldX,hero.z-oldZ)>.0001;
  root.position.set(hero.x,0,hero.z);
  for(const mark of [circle,markers[0]]){mark.position.x=hero.x;mark.position.z=hero.z;}
  const central=!!link&&hero.x**2+hero.z**2<=100;
  if(central!==lastZone){
   lastZone=central;ui.zone.hidden=!central;
   banner.show({mode:central?'pvp':'safe',duration:1800});
  }
  const foe=central&&game.opponents?.find(([, , ,u,v])=>u*u+v*v<=100&&(u-hero.x)**2+(v-hero.z)**2<=radius**2);
  const target=foe?game.players.length:game.target(0);
  const peer=hero.action?.peer||foe?.[0];
  if(peer){
   const pos=others.position(peer);
   if(pos)aim.position.copy(pos);else if(foe)aim.position.set(foe[3],0,foe[4]);
  }
  const victim=game.players[hero.action?.target||target]||aim.position;
  if(ui.selfBubble&&!ui.selfBubble.hidden){
   const [u,v]=project(root,2.1);
   ui.selfBubble.style.transform='translate('+u+'px,'+v+'px) translate(-50%,-100%)';
  }
  const royalOpening=game.contest?.[0]===1&&game.contest[1]===game.contestSelf;
  const openingTime=openingClip&&!hero.action&&hero.hp&&!moving&&game.state==='running'
   ?royalOpening?Math.max(0,Math.min(1,game.contest[2]/6000))*openingClip.duration
    :chestMotionTime(game.opening,game.time,openingClip.duration):null;
  const openingChest=openingTime!==null&&(royalOpening?{x:0,z:0}:(game.opening?.chest||nearby(game)));
  if(hero.action||moving||openingChest){
   const facing=hero.action?victim:openingChest;
   const yaw=facing?Math.atan2(facing.x-hero.x,facing.z-hero.z):Math.atan2(dx,dz);
   const diff=yaw-root.rotation.y;root.rotation.y+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-22*dt));
  }
  if(openingTime!==null){
   const opening=play(openingClip,false,2.5);
   opening.timeScale=0;
   opening.time=Math.min(openingTime,openingClip.duration-.001);
  }else play(!hero.hp?clips.Defeat||clips.Dead:hero.action?(hero.action.kind==='skill'?cast:attack):moving?runClip:idle,!hero.action&&hero.hp>0);
  mixer.update(dt);
  // Keep correcting during the same 120 ms fade used to leave the chest pose.
  if(openingTime!==null)chestGrounding=.12;
  else chestGrounding=Math.max(0,chestGrounding-dt);
  if(chestGrounding>0)root.position.y+=chestFootLift();
  audio.combat(!!target||!!hero.action,now);
  if(hero.action&&!(mage(card.hero)&&hero.action.kind==='auto')){
   const t=(game.time-hero.action.time)/(hero.action.impactAt-hero.action.time);
   const shift=t<.55?-.14*t/.55:t<1?-.14+.53*(t-.55)/.45:.39*Math.max(0,1-(game.time-hero.action.impactAt)/.32);
   root.position.x+=Math.sin(root.rotation.y)*shift;root.position.z+=Math.cos(root.rotation.y)*shift;
  }
  const scale=Math.max(1,Math.min(1.7,.78/camera.aspect));
  const distance=8*scale*zoom,offset=distance*Math.cos(pitch);
  focusDepth.value=distance;
  camera.position.set(hero.x-sin*offset,.6+distance*Math.sin(pitch),hero.z-cos*offset);
  camera.lookAt(hero.x,.6,hero.z);camera.updateMatrixWorld();
  const dot=$('dot');dot.style.left=(hero.x+30)/.6+'%';dot.style.top=(30-hero.z)/.6+'%';
  dot.style.transform='translate(-50%,-50%) rotate('+yaw+'rad)';
  for(const event of game.drain()){
   audio.event(event);
   if(!event.peer||event.type==='action'||event.target===0)fx?.event(event);
   if(event.type==='orcLoot'){
    reward.textContent=lang==='it'?'+100 Shard · +1 chiave rossa nello zaino':'+100 Shards · +1 red key in bag';
    reward.animate([{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.8},{opacity:0}],2600);
   }
   if(event.type==='contestLoot')rewards.show(event,null);
   if(event.type==='chest'){
    const box=boxes[event.index];
    box.clip.reset().play();
    rewards.show(event,box.mixer);
   }
   if(event.type==='damage'&&event.target===0)rewards.close();
   if(event.type==='level'){extraction.levelUp(event);continue;}
   if(event.type==='xp'){
    reward.textContent='+'+event.amount+' '+t.xp;
    reward.animate([{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.72},{opacity:0}],1450);
   }
   if(event.type==='skill')skill.animate([{transform:'scale(1.12)'},{transform:'scale(1)'}],350);
   if(event.type==='damage'||event.type==='heal'){
    const [left,top]=project(actors[event.target],event.ally?2.36:1.9);
    const el=document.createElement('div');el.className='damage';el.textContent=(event.type==='heal'?'+':'−')+event.amount;
    el.style.cssText='left:'+left+'px;top:'+top+'px;color:'+(event.type==='heal'?'#86ffaf':event.critical?'gold':event.ally?'#72ffec':event.target?'white':'#ff8787');
    document.body.append(el);setTimeout(()=>el.remove(),720);
   }
  }
  for(const box of boxes)if(box.clip.isRunning())box.mixer.update(dt);
  audio.tick(game.time);
  tickRoyal(dt);
  const chest=nearby(game),royalAction=contestAction(hero);
  open.hidden=!royalAction&&(!chest||!!target||!hero.hp);
  if(!open.hidden&&royalAction){
   const c=game.contest,progress=c[0]===1?Math.min(1,c[2]/6000):0;
   open.style.setProperty('--progress',progress*100+'%');
   const label=c[0]===1?t.decimal(6-progress*6,1)+' '+t.second:contestNames[1]+' · 6 '+t.second;
   if(open.textContent!==label)open.textContent=label;
  }else if(!open.hidden){
   const progress=game.opening?(game.time-game.opening.start)/2.5:0;
   open.style.setProperty('--progress',progress*100+'%');
   const prompt=game.opening?t.decimal(Math.max(0,2.5-progress*2.5))+' '+t.second:names[4]+' · '+t.decimal(2.5)+' '+t.second;
   if(open.textContent!==prompt)open.textContent=prompt;
  }
  if(xp.dataset.val!==String(game.xp)+'/'+game.level){
   xp.dataset.val=game.xp+'/'+game.level;
   const atk=sessionAttackFactor(game.level,game.liveBalance),crit=1+.18*(game.level-1);
   ui.stats.textContent=t.atk+' ×'+t.decimal(atk)+' · '+Math.round(game.base.attack*atk)+'\n'+t.crit+' ×'+t.decimal(crit,2)+' · '+Math.min(25,Math.round(game.base.crit*crit))+'%';
   $('champLevel').textContent=t.level+' '+game.level;
   $('atk').textContent=t.atk+' '+Math.round(game.base.attack*atk)+' ×'+t.decimal(atk);
   $('crit').textContent=t.crit+' '+Math.min(25,Math.round(game.base.crit*crit))+'% ×'+t.decimal(crit,2);
   xp.firstChild.textContent=game.level>=10?t.max:t.xp+'  '+game.xp+' / '+game.required;
   xp.lastChild.style.width=game.level>=10?'100%':100*game.xp/game.required+'%';
  }
  circle.material.color.setHex(target?0xff3345:0x278aff);
  if(areaMarker){
   const a=boss.action;
   areaMarker.visible=boss.available!==false&&a?.kind==='orcArea'&&!a.done&&game.time<a.impactAt;
   if(areaMarker.visible){
    areaMarker.position.set(boss.x,.08,boss.z);
    areaMarker.material.opacity=.55+.35*Math.sin(game.time*13)**2;
   }
  }
  for(let i=1;i<game.players.length;i++){
   const q=game.players[i],obj=actors[i],label=labels[i];
   if(q.type!==orcType)audio.observe(i,q,now);
   projected.set(q.x,1,q.z).project(camera);
   const dying=q.type===orcType&&q.deadAt!=null&&game.time-q.deadAt<=3;
   const visible=q.available!==false&&(q.hp>0||dying)&&projected.z<1&&projected.z> -1&&Math.abs(projected.x)<1.55&&Math.abs(projected.y)<1.6&&(camera.position.x-q.x)**2+(camera.position.z-q.z)**2<32**2;
   if(visible!==obj.visible){
    obj.visible=visible;
   }
   markers[i].visible=visible&&!dying;label.hidden=!visible||dying;
   if(!visible)continue;
   const victim=q.focus?others.position(q.focus):hero;
   obj.rotation.y=q.action&&victim?Math.atan2(victim.x-q.x,victim.z-q.z):q.heading;
   motions[i](q,dt);
   const thrust=q.type!==orcType&&q.action?Math.sin(Math.PI*(game.time-q.action.time)/(q.action.endAt-q.action.time)):0;
   obj.position.set(q.x+Math.sin(obj.rotation.y)*thrust*.41,q.type===1&&q.walking?.14*Math.abs(Math.sin(game.time*6)):0,q.z+Math.cos(obj.rotation.y)*thrust*.41);
   const [u,v]=project(obj,heights[q.type]+.62);label.hidden=dying||projected.z>1||projected.z< -1||v<80||(v<147&&u<235)||v>viewHeight;label.style.transform='translate('+(u-40)+'px,'+v+'px)';
   if(label.dataset.level!==String(game.level)){
    label.dataset.level=game.level;
    label.firstChild.textContent=(q.type===orcType?bossName:names[q.type])+' · '+q.level;
    label.firstChild.style.color=q.level<=game.level?'#77ff99':q.level===game.level+1?'#ffe367':'#ff7165';
   }
   if(label.dataset.life!==String(q.hp)){label.dataset.life=q.hp;label.lastChild.textContent=q.hp;label.children[1].style.transform='scaleX('+q.hp/q.maxHp+')';}
  }
  if($('value').dataset.life!==String(hero.hp)){
   $('value').dataset.life=hero.hp;$('value').textContent=hero.hp+' / '+hero.maxHp+' '+t.hp;$('life').style.transform='scaleX('+hero.hp/hero.maxHp+')';
  }
  const basicWait=Math.max(0,hero.nextAuto-game.time);
  attackButton.disabled=!target||!hero.hp||!!hero.action||!!game.opening||basicWait>0||game.state!=='running';
  const attackText=basicWait>.05?t.decimal(Math.ceil(basicWait*10)/10,1)+' s':'';
  if(attackTimer.textContent!==attackText){
   attackTimer.textContent=attackText;
   attackButton.classList.toggle('cooling',!!attackText);
  }
  const wait=Math.ceil(hero.cooldowns.skill-game.time);
  const disabled=!target||!game.canQueue(0,'skill');
  if(skill.disabled!==disabled)skill.disabled=disabled;
  const text=wait>0?wait+t.second:skillLabel;
  if(skillCaption.textContent!==text)skillCaption.textContent=text;
  others.draw(dt,game.time);fx?.draw(game.time);
  renderWorld(dt);
  stats.render(performance.now(),!!link);
  if(game.state!=='running'){
   atlas.close();banner.hide({instant:true});
   $('bag').hidden=$('loot').hidden=potion.hidden=true;
   rewards.close();
   if(game.state==='extracted'||game.state==='quota'){
    $('restart').hidden=!!link;
    audio.victory();extraction.success();celebrate();return;
   }
   audio.stop();if(game.state==='finished'||game.state==='expired'){
    $('restart').hidden=!!link;
    extraction.success(game.state==='expired'?extraction.expired:ui.defeat);celebrate(true);return;
   }
   $('result').hidden=false;
   $('result').textContent=game.state==='expired'?extraction.expired:game.state==='error'?words[4]:!hero.hp?words[2]:(game.paid?words[3]:words[1])+'\n'+balance;
   $('restart').hidden=!!link;open.hidden=controls.hidden=pad.hidden=true;return;
  }
  raf=requestAnimationFrame(frame);
 }
 audio.start();
 if(card.live?.ticket)link=connect(card,game,others,stats,ui);
 loading.set(95);frame(performance.now());await loading.finish();
}
run().catch(e=>{console.error(e);audio.stop();loading.error();});
addEventListener('pagehide',()=>{cancelAnimationFrame(raf);cancelAnimationFrame(resizeFrame);observer.disconnect();abort.abort();sky?.dispose();ramp.dispose();loader.dispose();renderer.dispose();renderer.forceContextLoss();},{once:true});
