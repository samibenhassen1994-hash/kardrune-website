import {sceneStart} from './scene-sync.mjs';
import {mountArenaFooter} from './arena-footer.mjs?v=20261213d';
import {createLoadingScreen} from './loading-screen.mjs?v=20261213d';
import {createArenaOrbit} from './arena-orbit.mjs?v=20261213d';
import {createOfficialRenderer} from './official-renderer.mjs?v=20261213a';
import {resolveQuality,loadQuality} from './rendering-quality.mjs';
import {createGraphicsControls} from './graphics-controls.mjs';
import {createArenaDiagnostics} from './arena-diagnostics.mjs';
import {createGateEntrance,gateSeconds} from './gate-entrance.mjs?v=20261213g';
import * as T from './vendor/three.module.js';

import {GLTFLoader} from './vendor/GLTFLoader.js';

import {createStylizedRenderer} from './stylized-renderer.mjs';

import {createSkillDirector,SKILL_CINEMATICS} from './skill-cinematics.mjs';

import {createCombatAudio,animationRate,COMBAT_RATE} from './combat-audio.mjs';

import {Duel} from './duel-state.mjs';
import {captureRestRig} from './motion-library.mjs?v=20261213a';

const $=id=>document.getElementById(id);

export async function mount({mode}={}){

 const canvas=document.querySelector('canvas'),stage=document.querySelector('.arena');
 const roster={aria:['Aria','Aria.glb',3.3],dren:['Dren','Dren.glb',3.3],kael:['Kael','Kael.glb',3.4],lira:['Lira','Lira.glb',3.2],rhea:['Rhea','Rhea.glb',3.3],tor:['Tor','Tor.glb',3.5],neris:['Neris','Neris.glb',3.25],nyra:['Nyra','Nyra.glb',3.15],poseidon:['Poseidone','Poseidon.glb',3.8],apollo:['Apollo','Apollo.glb',3.7],ares:['Ares','Ares.glb?v=60fps',3.7],atena:['Atena','Athena.glb',3.4],ade:['Ade','Hades.glb',3.8],zeus:['Zeus','ZeusCombat.glb',4.15],sam:['Sam','SamCombat.glb?v=20261127-new',3.1]};
 const params=new URLSearchParams(location.search);
 const adventure=mode==='adventure'||document.body.dataset.arenaMode==='adventure'||params.get('mode')==='adventure'||/\/adventure(?:\.html)?\/?$/.test(location.pathname);
 if(adventure)roster.goblin=['Goblin','GoblinLootrunner.fbx',2.2];
 const onlineMode=!adventure&&params.get('mode')==='online';
 const prepare=onlineMode?JSON.parse(decodeURIComponent(location.hash.slice(1))):null;
 if(onlineMode||adventure){for(const selector of ['.mode-links','.roster','.arena-foot'])document.querySelector(selector)?.setAttribute('style','display:none');}
 const online=prepare?{snapshot:prepare,send:message=>parent.postMessage(message,location.origin)}:null;
 const realtimeMode=adventure||onlineMode||params.get('mode')==='realtime';let realtime=null,disposeTeamEnvironment=null;
 if(params.get('embedded')==='1'){document.body.classList.add('official-fullscreen');document.querySelector('header').hidden=true;$('back-game').hidden=true;}
 const pick=(key,fallback)=>Object.hasOwn(roster,params.get(key))?params.get(key):fallback;
 const teamMode=adventure||(onlineMode?prepare.team===true:realtimeMode&&params.get('format')!=='duel');
 const official=(onlineMode||adventure)&&teamMode;
 const teamSelection=adventure?(await import('./adventure-team.mjs')).adventureSelection(location.hash):teamMode&&!onlineMode?await (await import('./team-selection.mjs')).chooseTeam(roster):null;
 const alias=id=>({athena:'atena',hades:'ade'}[id]||id);
 const ordered=prepare?.team?(prepare.selfIndex===0?prepare.cards:[...prepare.cards.slice(3),...prepare.cards.slice(0,3)]):null;
 const onlineTeam=ordered?{ids:Object.fromEntries(['hero','ally1','ally2','zeus','enemy1','enemy2'].map((key,i)=>[key,alias(ordered[i].hero)])),skills:ordered.map(c=>c.skillId)}:null;
 const ids=onlineTeam?.ids||(online?{hero:alias(prepare.cards[prepare.selfIndex].hero),zeus:alias(prepare.cards[1-prepare.selfIndex].hero)}:teamSelection?.ids||{hero:pick('hero','atena'),zeus:pick('opponent','zeus')});
 if(teamMode)document.body.classList.add('team-mode');
 const game=new Duel(ids);
 const label=id=>roster[ids[id]][0];
 for(const [select,slot,key] of [['left','hero','hero'],['right','zeus','opponent']]){
  $(select).replaceChildren(...Object.entries(roster).map(([id,[name]])=>new Option(name,id)));
  $(select).value=ids[slot];$(select).onchange=()=>{params.set(key,$(select).value);location.search=params;};
  $(slot+'-card').querySelector('h2').textContent=label(slot);
 }
 const spells=[
  ['Cast2','Dardo solare',0xffb645],['Cast3','Luce dello zaffiro',0x64ddff],
  ['Cast4','Sigillo di Atena',0xffda70],['Cast5','Giudizio dell’aurora',0xff866f],
  ['Cast6','Fiamma sacra',0xff9237],['Cast7','Impulso celeste',0xad9cff],
  ['Cast8','Lampo dorato',0xffeb98]
 ];
 const choices={goblin:[['Attack','Attacco']],aria:[['Attack','Attacco']],dren:[['Attack','Attacco']],kael:[['Attack','Attacco']],lira:[['Attack','Attacco']],rhea:[['Attack','Attacco']],tor:[['Attack','Attacco']],neris:[['Attack','Dardo spirituale'],['SpiritBond','Richiamo dello spirito']],nyra:[['Attack','Calcio circolare'],['FlowerDance','Danza floreale']],poseidon:[['Attack','Attacco del tridente'],['SovereignTide','Marea Sovrana']],apollo:[['Attack','Dardo di luce'],['HealingLight','Luce Guaritrice']],ares:[['Attack','Attacco normale'],['WarFury','Furia di Guerra'],['Crouch_and_Step_Back','Passo evasivo'],['Jump_with_Arms_and_Legs_Open','Assalto in salto']],atena:spells,ade:[['Attack','Attacco normale'],['ShadowPact','Patto delle Ombre']],zeus:[['Attack','Colpo fisico'],['DivineJudgment','Giudizio Divino']],sam:[['Attack','Colpo fisico'],['C1','Colpo preciso'],['C2','Pelle dura'],['C3','Resistenza'],['C4','Tenacia'],['C5','Mira stabile']]};
 const selected=Object.fromEntries(Object.keys(ids).map(slot=>[slot,choices[ids[slot]][0][0]]));
 let displayedTurn;
 const hintFor=id=>ids[id]==='poseidon'?'Marea Sovrana: +16 al primo attacco, −30% al primo colpo subito.':ids[id]==='apollo'?'Luce Guaritrice: cura fino a 45 PS dopo il primo colpo subito, se sopravvive.':ids[id]==='ares'?'Furia di Guerra: +12% ATK e +15 danni al primo attacco.':ids[id]==='ade'?'Patto delle Ombre recupera il 12% del danno diretto inflitto.':'Scegli un’abilità sotto Attacco, oppure para.';
 const scene=new T.Scene();scene.fog=new T.FogExp2(0x121e30,.025);

 const camera=new T.PerspectiveCamera(34,1,.1,80);let focused=false;

 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;

 const art=official?createOfficialRenderer(renderer,scene,{quality:resolveQuality(loadQuality(),navigator)}):params.get('style')==='original'?null:createStylizedRenderer(renderer,scene);
 const orbit=official?createArenaOrbit(renderer.domElement,camera,T,onlineMode):null;
 const resultFooter=official&&onlineMode?mountArenaFooter(prepare):null;
 if(!official)document.getElementById('scene-cover')?.remove();
 const loadScreen=official?createLoadingScreen(prepare?.language):null;loadScreen?.set(5);
 const graphics=official?createGraphicsControls(stage,renderer,q=>art.setQuality(q),()=>resize()):null;
 const diagnostics=official?createArenaDiagnostics(stage,renderer,params.get('diagnostics')==='1'):null;
 if(!art){
 scene.add(new T.HemisphereLight(official&&onlineMode?0xbddaff:0xcedfff,official&&onlineMode?0x593960:0x44405c,official&&onlineMode?1.8:2));

 for(const [pos,color,power] of [[[0,7,5],0xffe6c6,3],[[-5,4,1],0x95baff,2],[[3,5,-4],0x4fa5ff,4]]){const l=new T.DirectionalLight(official&&onlineMode&&pos[0]===0?0xffd49f:color,power);l.position.set(...pos);scene.add(l);}

 }

 const flash=new T.PointLight(0x74ceff,0,14);flash.position.set(1,3,1);scene.add(flash);

 const cinematic=!realtimeMode&&Object.values(ids).includes('zeus')?createSkillDirector({scene,camera,renderer,stage}):null;
 const sfx=createCombatAudio(document.querySelector('.utilities'),stage);
 const fighters={},companions={};let companionTime=0;let intro=null,walkData=null;let preview=0;let active=null,disposed=false,raf=0,last=0,fxTime=0,bolts=new T.Group();scene.add(bolts);

 const abort=new AbortController();
 const assetLoader=official?(await import('./optimized-loader.mjs')).createOptimizedLoader(renderer,abort.signal):null;let optimizedManifest,entry;

 function free(root){const gs=new Set(),ms=new Set(),ts=new Set();root.traverse(o=>{if(o.geometry)gs.add(o.geometry);for(const m of [].concat(o.material||[])){ms.add(m);for(const v of Object.values(m))if(v?.isTexture)ts.add(v);}});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());ts.forEach(t=>{t.dispose();t.source?.data?.close?.();});}

 function clearBolts(){for(const o of [...bolts.children]){free(o);bolts.remove(o);}flash.intensity=0;document.body.dataset.lightning='false';}

 function resize(){const w=stage.clientWidth,h=stage.clientHeight;renderer.setPixelRatio(graphics?graphics.pixelRatio:Math.min(devicePixelRatio,1.5,Math.sqrt(1400000/(w*h))));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();frameCamera();cinematic?.rebase();}

 function frameCamera(){if(orbit){orbit.apply();camera.updateProjectionMatrix();return;}if(teamMode){camera.position.set(camera.aspect<1?-24:-18,camera.aspect<1?21:16,camera.aspect<1?25:19);camera.lookAt(.6,1.7,0);camera.updateProjectionMatrix();return;}if(fighters.hero)fighters.hero.model.visible=!focused;if(focused){camera.position.set(3.7,3.7,6.0);camera.lookAt(1.35,2.95,0);}else{const mobile=camera.aspect<1;camera.position.set(0,mobile?12:10.8,mobile?21:16.8);camera.lookAt(0,1.85,0);}camera.updateProjectionMatrix();}

 const observer=new ResizeObserver(resize);observer.observe(stage);

 function clipSpeed(id,name){
  if(name==='DivineJudgment')return SKILL_CINEMATICS.DivineJudgment.animationRate;
  return animationRate(name);
 }
 function clipDuration(id,name){
  return fighters[id].actions[name].getClip().duration/clipSpeed(id,name);
 }
 function play(id,name,fade=0){const f=fighters[id];if(!f)return;if(name==='Idle'&&(!realtimeMode&&id!==game.turn||!f.actions.Idle))name='Waiting';

  const next=f.actions[name],loop=['Idle','Waiting','Walking'].includes(name);if(fade){for(const action of Object.values(f.actions))if(action.isRunning())action.fadeOut(fade);}else f.mixer.stopAllAction();next.reset().setEffectiveTimeScale(clipSpeed(id,name)).setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);next.clampWhenFinished=!loop;if(fade)next.fadeIn(fade);next.play();f.current=name;document.body.dataset[id+'Clip']=name;document.body.dataset[id+'Rate']=String(clipSpeed(id,name));}

 function ui(){if(realtimeMode)return;const busy=!!intro||preview>0||!!active||!fighters.zeus||!fighters.hero;const end=!!game.winner;

  for(const id of ['hero','zeus']){$(id+'-hp').textContent=`${game.hp[id]} / ${game.maximum(id)}`;$(id+'-bar').style.width=(100*game.hp[id]/(game.maximum(id)))+'%';$(id+'-card').classList.toggle('active',game.turn===id&&!end);}

  $('attack').disabled=busy||end;$('guard').disabled=busy||end;$('judgment').disabled=busy||end||game.turn!=='zeus';

  const turn=active?.actor??game.turn;
  if(displayedTurn!==turn){
   $('skill').replaceChildren(...choices[ids[turn]].map(([id,name])=>new Option(name,id)));
   $('skill').value=selected[turn];displayedTurn=turn;
   for(const b of document.querySelectorAll('.skill-button'))b.remove();
   for(const [clip,name] of choices[ids[turn]].slice(1)){
    const b=document.createElement('button');b.className='skill-button special';b.dataset.clip=clip;
    const icon=document.createElement('b');icon.textContent=ids[turn]==='poseidon'?'≋':ids[turn]==='apollo'?'☀':ids[turn]==='zeus'?'ϟ':'✦';
    const text=document.createElement('span');text.textContent=name;const sub=document.createElement('small');sub.textContent='Abilità';text.append(sub);b.append(icon,text);b.title=hintFor(turn);
    b.onclick=()=>{selectSkill(clip);start(clip==='DivineJudgment'?'judgment':'attack');};$('ability-buttons').append(b);
   }
   $('attack').querySelector('small').textContent=choices[ids[turn]][0][1];

  }
  for(const b of document.querySelectorAll('.skill-button'))b.disabled=busy||end;
  for(const id of ['left','right','focus'])$(id).disabled=busy;
  $('turn').textContent=intro?'INGRESSO':end?'DUELLO CONCLUSO':busy?'AZIONE IN CORSO':label(turn);
  $('round').textContent='TURNO '+game.round;
  $('action-title').textContent=intro?'Entrano i combattenti':end?'Vince '+label(game.winner):busy?'Azione in corso…':'Turno di '+label(turn);
  $('hint').textContent=hintFor(turn);$('info').textContent=Object.values(ids).includes('ade')?hintFor(Object.keys(ids).find(id=>ids[id]==='ade')):'';
  $('previewSkill').disabled=busy||end;$('skill').disabled=busy||end;

  document.body.dataset.turn=game.turn;document.body.dataset.busy=String(!!active||!!intro||preview>0);document.body.dataset.intro=String(!!intro);document.body.dataset.winner=game.winner||'';

 }

 function log(text){const li=document.createElement('li');li.textContent=text;$('log').prepend(li);while($('log').children.length>6)$('log').lastChild.remove();}

 function start(kind){if(active||intro||preview||disposed||!fighters.hero||!fighters.zeus)return;if(focused){focused=false;frameCamera();$('focus').textContent='OSSERVA '+label('zeus');}sfx.unlock();const a=game.begin(kind);if(!a)return;

  const clip=kind==='guard'?'Parry':selected[a.actor];
  const length=clipDuration(a.actor,clip);

  const impact=kind==='judgment'?SKILL_CINEMATICS.DivineJudgment.impact:length*.45;

  active={...a,clip,time:0,impact,duration:kind==='judgment'?SKILL_CINEMATICS.DivineJudgment.duration:kind==='guard'?length:Math.max(length,impact+Math.min(.8,clipDuration(a.target,'Hit'))),done:false};

  sfx.begin({...active,actor:ids[a.actor]});play(a.actor,clip);play(a.target,'Waiting');if(kind==='judgment')cinematic?.start(clip,fighters[a.actor],fighters[a.target]);

  $('announcement').textContent=kind==='judgment'?'GIUDIZIO DIVINO':kind==='guard'?'GUARDIA ALZATA':skillName(clip);document.body.dataset.action=kind;ui();

 }

 const flare=new T.Group();
 const spark=new T.Mesh(new T.IcosahedronGeometry(.16,1),new T.MeshBasicMaterial({blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
 const halo=new T.Mesh(new T.TorusGeometry(.35,.035,8,36),spark.material.clone());
 flare.add(spark,halo);scene.add(flare);flare.visible=false;
 const tide=new T.Group();scene.add(tide);tide.visible=false;
 for(let i=0;i<3;i++){const wave=new T.Mesh(new T.TorusGeometry(.6+i*.16,.04,6,30,Math.PI),new T.MeshBasicMaterial({color:i===0?0xc2ffff:0x219ee6,transparent:true,opacity:.65,blending:T.AdditiveBlending,depthWrite:false}));wave.rotation.y=.2;wave.position.x=i*.14;tide.add(wave);}
 function spellEffect(id,time,impact,slot){
  if(id==='SovereignTide' && time>impact-.65 && time<impact+.45){
   const t=(time-impact+.65)/1.1;const from=fighters[slot].model.position.x,to=fighters[slot==='hero'?'zeus':'hero'].baseX;
   tide.visible=true;tide.position.set(T.MathUtils.lerp(from,to,Math.min(t*1.5,1)),.2,0);tide.scale.setScalar(.5+Math.sin(t*Math.PI)*1.7);tide.children.forEach(m=>m.material.opacity=Math.sin(t*Math.PI)*.85);
  }

  if((id==='ShadowPact'||id==='WarFury') && Math.abs(time-impact)<.65){
   const phase=(time-impact+.65)/1.3;
   flare.visible=true;flare.position.set(fighters[slot].model.position.x,.09,0);
   spark.scale.setScalar(.01);halo.rotation.set(-Math.PI/2,0,0);halo.scale.setScalar(.4+phase*8);
   halo.material.color.setHex(id==='WarFury'?0xff5225:0xc15dff);halo.material.opacity=Math.sin(Math.PI*phase);return;
  }
  const spell=spells.find(([key])=>key===id) || (ids[slot]==='neris'?[id,'Spirito',0x9ef4ec]:ids[slot]==='nyra'?[id,'Fiore',0xffafd9]:null) || (ids[slot]==='apollo'?[id,'Luce',0xffec88]:ids[slot]==='poseidon'?[id,'Acqua',0x40dfff]:null);
  if(!spell || time>impact+.42)return;
  const hero=fighters[slot],hand=id==='SpiritBond'&&companions[slot]?companions[slot]:hero.hands[0];if(!hand)return;
  const from=hand.getWorldPosition(new T.Vector3()),to=new T.Vector3(fighters[slot==="hero"?"zeus":"hero"].baseX,2.15,.25);
  const travel=Math.min(.42,impact*.55),t=T.MathUtils.clamp((time-impact+travel)/travel,0,1);
  const burst=Math.max(0,(time-impact)/.42);
  flare.visible=true;flare.position.copy(from).lerp(to,t);flare.position.y+=.45*Math.sin(Math.PI*t);
  spark.material.color.setHex(spell[2]);halo.material.color.setHex(spell[2]);
  spark.scale.setScalar((.65+.35*Math.sin(time*12)**2)*(1-burst));halo.scale.setScalar(.7+burst*3);
  halo.quaternion.copy(camera.quaternion);halo.rotateZ(time*5);halo.material.opacity=1-burst;
 }

 const basisQ=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
 function beginIntro(){
  if(!fighters.hero||!fighters.zeus)return;
  focused=false;frameCamera();
  intro={time:0,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?.6:3.2/COMBAT_RATE,near:camera.position.clone(),far:teamMode?camera.position.clone().multiplyScalar(1.25):new T.Vector3(0,12,27)};
  for(const [id,f] of Object.entries(fighters)){f.model.visible=true;f.model.position.x=f.baseX+(f.baseX<0?-4.6:4.6);if(f.actions.Walking)play(id,'Walking');else f.mixer.stopAllAction();}
  $('announcement').textContent=label('hero')+'  VS  '+label('zeus');ui();
 }
 function updateIntro(dt){
  intro.time+=dt;const t=Math.min(1,intro.time/intro.duration),smooth=t*t*(3-2*t);
  camera.position.copy(intro.far).lerp(intro.near,smooth);camera.lookAt(0,1.85,0);
  for(const [id,f] of Object.entries(fighters)){
   f.model.position.x=f.baseX+(f.baseX<0?-4.6:4.6)*(1-t);
   if(!f.actions.Walking){
    const frame=walkData.frames[Math.floor(intro.time*walkData.fps*COMBAT_RATE)%walkData.frames.length];
    for(const b of f.walkBones){if(!frame[b.key])continue;const q=basisQ.clone().multiply(new T.Quaternion().fromArray(frame[b.key])).multiply(basisQ.clone().invert());
     b.bone.quaternion.copy(b.local).multiply(b.rest.clone().invert().multiply(q).multiply(b.rest));}
   }
  }
  if(t===1){intro=null;for(const [id,f] of Object.entries(fighters)){for(const b of f.walkBones)b.bone.quaternion.copy(b.local);f.model.position.x=f.baseX;play(id,'Idle');}$('announcement').textContent='';frameCamera();ui();}
 }
 let healBurst=null;
 const healing=new T.Group();scene.add(healing);healing.visible=false;
 for(let i=0;i<12;i++){const m=new T.Mesh(new T.OctahedronGeometry(.055),new T.MeshBasicMaterial({color:0xffed9c,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));healing.add(m);}
 function updateHealing(dt){
  healing.visible=!!healBurst;if(!healBurst)return;healBurst.time+=dt;const t=healBurst.time/1.2;
  healing.position.copy(fighters[healBurst.slot].model.position);
  healing.children.forEach((m,i)=>{const a=i*Math.PI/6+t*2;m.position.set(Math.cos(a)*.65,.3+t*2.6+(i%3)*.12,Math.sin(a)*.65);m.material.opacity=1-t;m.rotation.y=t*5;});
  if(t>=1){healBurst=null;healing.visible=false;}
 }
 function updateCompanions(dt){
  companionTime+=dt;
  for(const [slot,spirit] of Object.entries(companions)){
    const f=fighters[slot];spirit.visible=f.model.visible&&(realtimeMode?f.companionVisible!==false:!game.winner||game.winner===slot);
    spirit.position.set(f.model.position.x+(f.baseX<0?-.82:.82),.85+Math.sin(companionTime*2)*.065,f.model.position.z+.7);
    spirit.rotation.y=f.baseYaw;
  }
 }
 function reset(){sfx.unlock();sfx.reset();cinematic?.stop();companionTime=0;intro=null;healBurst=null;healing.visible=false;flare.visible=false;preview=0;game.reset();active=null;clearBolts();for(const id of ['hero','zeus']){if(fighters[id]){fighters[id].model.rotation.z=0;fighters[id].model.position.x=fighters[id].baseX;fighters[id].model.rotation.y=fighters[id].baseYaw;play(id,'Idle');}}$('announcement').textContent='';$('damage').textContent='';$('log').replaceChildren();log(label('hero')+' apre lo scontro.');document.body.dataset.action='';beginIntro();ui();}

 const frameSamples=[];
 window.kardrunePerformance=diagnostics?()=>diagnostics.summary():()=>({frames:frameSamples.length,meanFrameMs:frameSamples.length?frameSamples.reduce((a,b)=>a+b,0)/frameSamples.length:0,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,heapBytes:performance.memory?.usedJSHeapSize??null});
 function tick(now){if(disposed||document.hidden)return;diagnostics?.frame(now);if(last)graphics?.sample(now-last,now);if(last&&now-last<1000){frameSamples.push(now-last);if(frameSamples.length>180)frameSamples.shift();}if(params.get('review')==='1'){updateCompanions(0);renderer.render(scene,camera);raf=requestAnimationFrame(tick);return;}const dt=last?Math.min((now-last)/1000,.05):0;last=now;

  for(const f of Object.values(fighters))f.mixer.update(dt);
  if(intro)updateIntro(dt);
  if(realtime){realtime.draw(dt);updateCompanions(dt);art?.update(fighters);renderer.render(scene,camera);raf=requestAnimationFrame(tick);return;}

  flare.visible=false;tide.visible=false;
  if(preview>0){const f=fighters[game.turn];const len=clipDuration(game.turn,f.current);spellEffect(f.current,len-preview,len*.45,game.turn);}
  if(preview>0){preview=Math.max(0,preview-dt);if(!preview){play(game.turn,'Idle');$('announcement').textContent='';ui();}}

  if(active){active.time+=dt;sfx.update(active.time);const a=active; spellEffect(a.clip,a.time,a.impact,a.actor);

   const actor=fighters[a.actor];const wave=Math.sin(Math.PI*Math.min(1,a.time/a.duration))**2;

   if(a.kind==='attack'){actor.model.position.x=actor.baseX+(a.actor==='hero'?1.15:-.85)*wave;}



   if(a.kind==='judgment'){
    cinematic?.update(a.time);
    const recoil=(a.time-a.impact)/.32;
    fighters[a.target].model.position.x=fighters[a.target].baseX+(a.target==='hero'?-.14:.14)*(recoil>0&&recoil<1?Math.sin(recoil*Math.PI):0);
   }else clearBolts();

   if(!a.done&&a.time>=a.impact){a.done=true;const result=game.resolve(a.id);if(result){

    if(result.healed||result.targetHealed)sfx.heal();
    if(result.healed)log(label(a.actor)+' recupera '+result.healed+' PS');
    if(result.targetHealed){healBurst={slot:a.target,time:0};log(label(a.target)+' · Luce Guaritrice: +'+result.targetHealed+' PS');}

    if(a.kind!=='guard'){

     play(a.target,'Hit');const p=new T.Vector3(fighters[a.target].model.position.x,2.4,.3).project(camera);$('damage').style.left=(p.x*.5+.5)*stage.clientWidth+'px';$('damage').style.top=(-p.y*.5+.5)*stage.clientHeight+'px';$('damage').textContent='−'+a.damage;

     log(`${label(a.actor)} · ${choices[ids[a.actor]].find(([clip])=>clip===a.clip)?.[1] || 'attacco'}: ${a.damage} danni.`);

    }else log((label(a.actor))+' in guardia: prossimo danno dimezzato.');ui();

   }}

   if(a.time>=a.duration){sfx.end();if(a.kind==='judgment')cinematic?.stop();active=null;clearBolts();$('damage').textContent='';$('announcement').textContent=game.winner?('VITTORIA DI '+label(game.winner)):'';for(const id of ['hero','zeus']){fighters[id].model.position.x=fighters[id].baseX;fighters[id].model.rotation.y=fighters[id].baseYaw;play(id,game.winner?(id===game.winner?'Victory':'Defeat'):'Idle',.12);}ui();}

  }

  updateHealing(dt);updateCompanions(dt);art?.update(fighters);renderer.render(scene,camera);raf=requestAnimationFrame(tick);

 }

 function visibility(){sfx.visibility();graphics?.reset();diagnostics?.resetClock();cancelAnimationFrame(raf);last=0;if(!document.hidden&&!disposed)raf=requestAnimationFrame(tick);}

 function dispose(){if(disposed)return;realtime?.dispose();resultFooter?.dispose();loadScreen?.dispose();orbit?.dispose();entry?.dispose();assetLoader?.dispose();graphics?.dispose();diagnostics?.dispose();disposeTeamEnvironment?.();sfx.dispose();cinematic?.dispose();art?.dispose();disposed=true;abort.abort();cancelAnimationFrame(raf);observer.disconnect();document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',pageHide);window.removeEventListener('pageshow',pageShow);for(const f of Object.values(fighters)){f.mixer.stopAllAction();f.mixer.uncacheRoot(f.model);}free(scene);renderer.dispose();renderer.forceContextLoss();delete window.kardrunePerformance;}

 function pageHide(e){sfx.reset();if(e.persisted){cancelAnimationFrame(raf);last=0;}else dispose();}

 function pageShow(e){if(e.persisted)visibility();}

 window.addEventListener('pagehide',pageHide);window.addEventListener('pageshow',pageShow);document.addEventListener('visibilitychange',visibility);

 canvas.addEventListener('webglcontextlost',e=>{if(disposed)return;e.preventDefault();$('loading').hidden=false;$('loading').textContent='Contesto grafico perso. Ricarica la pagina.';for(const id of ['attack','guard','judgment'])$(id).disabled=true;dispose();});

 function skillName(id){return choices[ids[game.turn]].find(([key])=>key===id)?.[1]||id;}

 function showSkill(id){if(!id||active||intro||preview)return;if(focused)$('focus').click();play(game.turn,id);preview=clipDuration(game.turn,id);$('announcement').textContent=skillName(id);ui();}

 function selectSkill(clip){const id=game.turn,oldMax=game.maximum(id);selected[id]=clip;game.skills[id]=clip;game.hp[id]=Math.max(1,game.hp[id]+game.maximum(id)-oldMax);$('skill').value=clip;}
 $('skill').onchange=()=>{selectSkill($('skill').value);ui();};
 $('previewSkill').onclick=()=>showSkill(selected[game.turn]);
 $('attack').onclick=()=>{selectSkill(choices[ids[game.turn]][0][0]);start('attack');};$('guard').onclick=()=>start('guard');$('judgment').onclick=()=>start('judgment');$('reset').onclick=reset;$('focus').onclick=()=>{focused=!focused;frameCamera();$('focus').textContent=focused?'TORNA ALL’ARENA':'OSSERVA '+label('zeus');};

 try{

  // Start only the two confirmed fighters. Identical heroes share transfer bytes,
  // but get separate rigs and mixers. Parse sequentially to bound mobile heap.
  const downloads=new Map();
  if(official){optimizedManifest=await fetch('optimized/manifest.json?v=20261213a',{signal:abort.signal}).then(r=>{if(!r.ok)throw Error('Asset manifest unavailable');return r.json();});for(const [hero,row]of Object.entries(optimizedManifest.heroes))roster[hero][1]=row.url;}
  if(online||adventure){
   for(const hero of Object.values(ids)){
    if(adventure&&hero==='goblin')continue;
    const url=roster[hero][1];
    if(downloads.has(url))continue;
    const pending=assetLoader?assetLoader.bytes(url):fetch(url,{signal:abort.signal}).then(response=>{
     if(!response.ok)throw Error('Asset '+url+': HTTP '+response.status);
     return response.arrayBuffer();
    });
    pending.catch(()=>{}); // The owning load below handles its failure.
    downloads.set(url,pending);
   }
  }
  const [arena,walk]=await Promise.all([
   assetLoader?assetLoader.load(optimizedManifest.arena.url):new GLTFLoader().loadAsync('RoyalArena.glb'),
   online&&!official?null:fetch('entrance-walk.json',{signal:abort.signal}).then(r=>{if(!r.ok)throw Error('Camminata non disponibile');return r.json();})
  ]);
  walkData=walk;loadScreen?.set(20);
  if(official){arena.scene.scale.setScalar(optimizedManifest.arena.scale);arena.scene.position.y=optimizedManifest.arena.y;}
  scene.add(arena.scene);art?.arena(arena.scene);
  if(official){
   // RoyalArena's circular floor is offset from the GLB origin after rotation.
   if(onlineMode){arena.scene.position.x+=2.15;arena.scene.position.z-=2.29;}
   arena.scene.rotation.y-=.72;const env=(await import('./base-environment/ambiente-pwa.mjs')).creaAmbientePWA(T,scene,{quota:-.12,maxDistanzaCamera:45,latoTexture:8});camera.far=Math.max(camera.far,env.minCameraFar);camera.updateProjectionMatrix();disposeTeamEnvironment=()=>env.rimuovi();}else if(teamMode)disposeTeamEnvironment=(await import('./team-environment.mjs')).addTeamEnvironment(scene,arena.scene);
  $('focus').textContent='OSSERVA '+label('zeus');
  const placements=teamMode?Object.keys(ids).map((id,i)=>[id,i<3?-2.2:2.2,i<3?Math.PI/2:-Math.PI/2,(i%3-1)*3.6]):[['hero',realtimeMode?-2.2:-1.55,Math.PI/2,0],['zeus',realtimeMode?2.2:1.4,-Math.PI/2,0]];
  let goblinAsset;
  for(const [id,x,rotation,z] of placements){
   const [,url,height]=roster[ids[id]];
   if(adventure&&ids[id]==='goblin'){
    const {loadGoblin,makeGoblin}=await import('./adventure-goblin.mjs');
    goblinAsset??=await loadGoblin();
    fighters[id]=makeGoblin(goblinAsset,{scene,art,x,z,rotation,height});
    play(id,'Idle');continue;
   }
   const bytes=await (downloads.get(url)??fetch(url,{signal:abort.signal}).then(response=>{
    if(!response.ok)throw Error('Asset '+id+': HTTP '+response.status);
    return response.arrayBuffer();
   }));
   const gltf=assetLoader?await assetLoader.parse(bytes):await new GLTFLoader().parseAsync(bytes,location.href);
   if(placements.filter(p=>roster[ids[p[0]]][1]===url).at(-1)?.[0]===id)downloads.delete(url);
   if(disposed){free(gltf.scene);return;}

   const model=gltf.scene;const rig=realtimeMode?captureRestRig(model,{restoreBind:!official}):null;art?.characters(model);
   // Scale the body independently of the removable sword.
   const body=model.getObjectByName('Mesh_0') || model;
   const box=new T.Box3().setFromObject(body);model.scale.setScalar(height/(box.max.y-box.min.y));model.position.set(x,-box.min.y*model.scale.x,z);model.rotation.y=rotation;scene.add(model);

   const mixer=new T.AnimationMixer(model),actions={};for(const c of gltf.animations)actions[c.name]=mixer.clipAction(c);

   if(official&&ids[id]==='poseidon'){for(const [name,source]of Object.entries({Waiting:'Idle',Parry:'Idle',Hit:'Face_Punch_Reaction_1',Victory:'Idle',Defeat:'Dead',Attack:'Heavy_Hammer_Swing',SovereignTide:'Charged_Axe_Chop'}))actions[name]??=actions[source];}
   for(const name of ['Waiting','Parry','Hit','Victory','Defeat',...choices[ids[id]].map(([clip])=>clip)])if(!actions[name])throw Error(`Clip ${name} mancante per ${id}`);

   const hands=[];model.traverse(o=>{if(o.isBone&&/(Left|Right)Hand$/i.test(o.name))hands.push(o);});if(ids[id]==='zeus'&&hands.length!==2&&!official)throw Error('Mani Mixamo mancanti');const walkBones=[];model.updateMatrixWorld(true);
   const rootQ=model.getWorldQuaternion(new T.Quaternion()).invert();
   model.traverse(b=>{if(!b.isBone)return;const key=b.name.toLowerCase().replace('mixamorig','').replace(/^[:_]+/,'');const aliases={body:'spine2',arml:'leftarm',armr:'rightarm',wristl:'leftforearm',wristr:'rightforearm',legl:'leftupleg',legr:'rightupleg'};
    walkBones.push({bone:b,key:aliases[key]||key,local:b.quaternion.clone(),rest:rootQ.clone().multiply(b.getWorldQuaternion(new T.Quaternion()))});});
   loadScreen?.set(20+Object.keys(fighters).length*9);
   fighters[id]={height,embeddedOnly:official&&ids[id]==='poseidon',model,mixer,actions,hands,walkBones,rig,baseX:x,baseZ:z,baseYaw:rotation};play(id,'Idle');
   if(ids[id]==='neris'){
    const spiritAsset=await new GLTFLoader().loadAsync('NerisSpirit.glb');
    if(disposed){free(spiritAsset.scene);return;}
    const spirit=spiritAsset.scene;const bounds=new T.Box3().setFromObject(spirit);
    spirit.scale.setScalar(1.35/(bounds.max.y-bounds.min.y));
    art?.characters(spirit);scene.add(spirit);companions[id]=spirit;
    document.body.dataset[id+'Companion']='neris-spirit';
   }


  }

  if(!online)await Promise.all([cinematic?.preload('DivineJudgment'),sfx.preload()]);
  if(realtimeMode){const {mountRealtime}=await import(teamMode?(adventure?'./team-controller.mjs?v=adventure-speed-1':'./team-controller.mjs?v=20261213g'):'./realtime-controller.mjs');realtime=await mountRealtime({online,adventure,teamSelection:onlineTeam||teamSelection,quality:()=>graphics?.quality,scene,camera,renderer,stage,fighters,ids,frameCamera,beginIntro,inIntro:()=>!!intro,cancelIntro:()=>{intro=null;}});}
  if(disposed)return;
  updateCompanions(0);resize();if(official&&renderer.compileAsync)await renderer.compileAsync(scene,camera);diagnostics?.loaded();
  if(official){
   loadScreen.set(92);
   for(const f of Object.values(fighters)){f.actions.Walking?.reset().play();f.mixer.update(.016);}
   art.update(fighters);
   for(let i=0;i<3;i++){renderer.render(scene,camera);await new Promise(requestAnimationFrame);}
   for(const f of Object.values(fighters)){f.actions.Walking?.stop();f.mixer.update(0);}
  }
  if(!online)await loadScreen?.finish();$('loading').hidden=true;document.body.dataset.ready='true';
  if(online){
   const receive=e=>{if(e.source===parent&&e.origin===location.origin){if(e.data?.type==='combat_state'&&e.data.matchId===prepare.matchId&&e.data.state!=='loading')entry?.cancel();realtime.acceptSnapshot(e.data);}};
   window.addEventListener('message',receive,{signal:abort.signal});
   if(!teamMode){const {playInitiative}=await import('./d20/initiative.mjs');await playInitiative({...prepare,scene,camera,renderer});}frameCamera();
   if(official){entry=createGateEntrance({arena:arena.scene,clips:arena.animations,fighters,walk,scene,camera,render:(s,c)=>renderer.render(s,c),update:()=>art.update(fighters),signal:abort.signal});let seen=false;try{seen=sessionStorage.getItem('kr-pvp-entry')===prepare.matchId;}catch{}const epoch=await sceneStart(prepare,loadScreen);
   if(seen||performance.now()-epoch>6350)entry.cancel();else{if(online)realtime.entrance(gateSeconds,Math.max(0,performance.now()-epoch)/1000);await entry.play(epoch);try{sessionStorage.setItem('kr-pvp-entry',prepare.matchId);}catch{}}diagnostics?.entered();}if(!disposed)online.send({type:'combat_ready',matchId:prepare.matchId,round:prepare.round});
  }
  if(params.get('review')==='1'){
    // Deterministic still: same camera, pose and assets for both art directions.
    for(const f of Object.values(fighters))f.mixer.setTime(0);
    art?.update(fighters);ui();renderer.render(scene,camera);
    document.body.dataset.review='ready';raf=requestAnimationFrame(tick);
    const meshes=[];scene.traverse(o=>{if(o.isMesh)meshes.push(o);});
    window.arenaReview={groundHits:new T.Raycaster(new T.Vector3(-1.55,5,0),new T.Vector3(0,-1,0)).intersectObject(arena.scene,true).map(h=>h.point.y).slice(0,5),triangles:meshes.reduce((sum,o)=>sum+(o.geometry.index?.count??o.geometry.attributes.position.count)/3,0),calls:renderer.info.render.calls,renderTriangles:renderer.info.render.triangles,programs:renderer.info.programs.length,characterMaterials:Object.fromEntries(Object.entries(fighters).map(([id,f])=>{const types=new Set();f.model.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))types.add(m.type);});return[id,[...types]];}))};
  }else{if(!realtimeMode)beginIntro();ui();raf=requestAnimationFrame(tick);}

 }catch(e){if(disposed)return;$('loading').hidden=false;$('loading').textContent='Impossibile caricare i personaggi. Ricarica la pagina.';console.error(e);dispose();if(official)createLoadingScreen(prepare?.language).error();}

}



