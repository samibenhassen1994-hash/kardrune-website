import {showTeamResults} from './team-results.mjs?v=20261212b';
import {OnlineReplica} from './online-replica.mjs?v=20261213c';
import * as T from './vendor/three.module.js';
import {TeamBattle} from './team-engine.mjs';
import {createAdventure} from './adventure-engine.mjs';
import {ACTIVE,SINGLE_USE} from './realtime-engine.mjs';
import {TEAM_SLOTS as slots,canonical} from './team-selection.mjs';
import {resolveProfile,parseProfiles} from './skill-profiles.mjs';
import {retargetMotion,createMotionLibrary} from './motion-library.mjs?v=20261208c';
import {prepareBasicMotions} from './basic-motions.mjs';
import {selectPresentationClip} from './presentation-config.mjs';
import {createRealtimePresentation} from './realtime-presentation.mjs?v=20261208c';
export async function mountRealtime(context){
 const {online,fighters,ids,stage,frameCamera,beginIntro,inIntro,cancelIntro,teamSelection,adventure=false}=context;
 const $=id=>document.getElementById(id);
 const [registry,catalog,profileText]=await Promise.all([fetch('skill-registry.json').then(r=>r.json()),fetch('motion-catalog.json').then(r=>r.json()),fetch('approved-skill-profiles.json').then(r=>r.text())]);registry.motions=catalog.clips;
 const approved=parseProfiles(registry,profileText).profiles,library=createMotionLibrary();
 const heroes=slots.map((slot,i)=>adventure&&i>=3?{id:'goblin',name:'Goblin '+(i-2),height:2.2,skill:'C1'}:({...registry.characters.find(h=>h.id===canonical(ids[slot])),skill:teamSelection.skills[i]}));
 const configs=[],timings=[],visuals=Array(6).fill(null),health=[],buttons=[];
 const toolbar=document.createElement('div');toolbar.className='team-toolbar';toolbar.innerHTML='<button data-action="reset">↻ Riparti</button><button data-action="team">Carte</button><span>3 vs 3</span><button data-action="audio">♪ Audio</button>';stage.append(toolbar);
 const hud=document.createElement('div');hud.className='team-health';stage.append(hud);
 const skillbar=document.createElement('div');skillbar.className='team-skills';skillbar.setAttribute('aria-label','Skill della squadra');stage.append(skillbar);
 function play(i,clip,rate=1,loop=false){const f=fighters[slots[i]],a=f.actions[clip]||f.actions.Idle||f.actions.Waiting;if(!a)return;f.mixer.stopAllAction();a.reset().setEffectiveTimeScale(rate).setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1);a.clampWhenFinished=!loop;a.play();f.current=clip;}
 function idle(i){const f=fighters[slots[i]],name=f.actions.Idle?'Idle':'Waiting';play(i,name,1,true);const a=f.actions[name];if(a){a.time=0;f.mixer.update(0);a.paused=!online;}}
 for(let i=0;i<6;i++){
  $('loading').textContent=`Preparazione squadra ${i+1} / 6…`;
  const h=heroes[i],f=fighters[slots[i]],c=resolveProfile(registry,approved,adventure&&i>=3?'sam':h.id,h.skill);configs.push(c);
  if(f.embeddedOnly){c.motionId='';c.animation='SovereignTide';}
  if(c.motionId&&!f.actions[c.motionId]){const data=await library.get(catalog.clips.find(m=>m.id===c.motionId));f.actions[c.motionId]=f.mixer.clipAction(retargetMotion(data,f.rig,c.motionId).clip);}
  c.clip=selectPresentationClip(f.actions,registry.skills.find(s=>s.id===h.skill),c);c.duration=Math.max(c.duration,(f.actions[c.clip]?.getClip().duration||1)/c.rate);
  c.basic=f.embeddedOnly?{attack:'Attack',critical:'Axe_Spin_Attack',dodge:'Parry',hit:'Hit'}:await prepareBasicMotions(f,adventure&&i>=3?'sam':h.id,catalog.clips,library,retargetMotion);
  const duration=2/1.75;c.attackRate=f.actions[c.basic.attack].getClip().duration/duration;c.criticalRate=f.actions[c.basic.critical].getClip().duration/duration;
  timings.push({attack:{duration,impact:duration*.45},criticalAttack:{duration,impact:duration*.45},skill:{duration:c.duration,impact:c.impact}});idle(i);
  const card=document.createElement('article');card.innerHTML='<strong></strong><meter min="0" max="700" value="700"></meter><span></span>';card.querySelector('strong').textContent=h.name;card.className=i<3?'ally':'enemy';card.setAttribute('aria-label','Vita di '+h.name);hud.append(card);health.push(card);
  if(i<3){const box=document.createElement('div');box.className='team-skill';const b=document.createElement('button');const name=registry.skills.find(s=>s.id===h.skill).name;b.setAttribute('aria-label',h.name+' · '+name);b.title=name;const img=new Image();img.src=h.cutin;img.alt=h.name;b.append(img,document.createElement('b'));const label=document.createElement('small');label.textContent=name;box.append(b,label);skillbar.append(box);buttons.push(b);}
 }
 let selected=0,links;
 if(online){
  links=document.createElementNS('http://www.w3.org/2000/svg','svg');
  links.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
  links.innerHTML='<defs>'+['#60dcff','#ff7369'].map((color,i)=>'<marker id="aim'+i+'" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="'+color+'"/></marker>').join('')+'</defs>';
  stage.append(links);
  hud.classList.add('duel-rings');
  health.forEach((card,i)=>{
   const face=new Image();face.src=heroes[i].cutin;face.alt=heroes[i].name;
   card.prepend(face);card.append(document.createElement('small'));
   card.style.order=String(i+(i>=3?1:0));
   card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label',hName(i));
   function hName(index){return (index<3?'🔵 ':'🔴 ')+heroes[index].name;}
   card.onclick=()=>{
    if(!engine.players[i]?.hp)return;
    if(i<3)selected=i;
    else engine.focus(selected,i);
    ui();
   };
   card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click();}};
   const line=document.createElementNS(links.namespaceURI,'path');
   line.setAttribute('fill','none');line.setAttribute('stroke',i<3?'#60dcff':'#ff7369');
   line.setAttribute('marker-end','url(#aim'+Number(i>=3)+')');links.append(line);card.line=line;
   if(i===0){const vs=document.createElement('b');vs.textContent='VS';vs.style.order='3';hud.append(vs);}
  });
 }
 const presentation=await createRealtimePresentation({...context,registry,heroes,configs,slots});
 void presentation.unlock().catch(()=>{});
 const engine=online?new OnlineReplica({...online.snapshot,team:true,onInput:online.send}):adventure?createAdventure(teamSelection.cards,timings):new TeamBattle(heroes.map(h=>({hero:h.id,skill:h.skill})),{duration:120},timings);
 let resultView=null;
 let armed=false,disposed=false,muted=false,last=performance.now(),accumulator=0,speed=1;
 if(adventure){const speedButton=document.createElement('button');speedButton.textContent='×1';speedButton.setAttribute('aria-label','Battle speed');speedButton.onclick=()=>{speed=speed%3+1;speedButton.textContent='×'+speed;};toolbar.append(speedButton);}
 function death(i){visuals[i]=null;const f=fighters[slots[i]];f.companionVisible=false;if(adventure&&i>=3&&!f.actions.Defeat){f.mixer.stopAllAction();f.model.rotation.z=-Math.PI/2;}else play(i,heroes[i].id==='neris'&&f.actions.Electrocuted_Fall?'Electrocuted_Fall':'Defeat',1.75);}
 function consume(){for(const e of engine.drain()){
  const i=e.actor,j=e.target;
  if(e.type==='action'){const c=configs[i],clip=e.presentationSkill?c.clip:e.critical?c.basic.critical:c.basic.attack,rate=e.presentationSkill?c.rate:e.critical?c.criticalRate:c.attackRate;play(i,clip,rate);visuals[i]={clip,rate,start:e.time,end:e.endAt};if(e.presentationSkill)presentation.start(i,e.time,{target:j});else presentation.attack();}
  else if(e.type==='action_end'&&!engine.players[i].action&&engine.players[i].hp>0){visuals[i]=null;idle(i);}
  else if(e.type==='skill'&&!e.manual)presentation.start(i,e.time,{passive:true,target:j});
  else if(e.type==='damage'){health[j].animate([{filter:'brightness(2)',borderColor:'#ff6565'},{filter:'brightness(1)',borderColor:'#56718c'}],{duration:420});presentation.number(j,(e.critical?'CRIT ':'')+'−'+e.amount,e.time);presentation.impact(j,e.time);if(engine.players[j].hp>0&&!engine.players[j].action){const clip=configs[j].basic.hit;play(j,clip,1.75);visuals[j]={clip,rate:1.75,start:e.time,end:e.time+fighters[slots[j]].actions[clip].getClip().duration/1.75};}}
  else if(e.type==='heal')presentation.number(i,'+'+e.amount,e.time,'#8fffc7');
  else if(e.type==='miss')presentation.number(j,'SCHIVATA',e.time,'#a0efff');
  else if(e.type==='block')presentation.number(i,'BARRIERA',e.time,'#a0efff');
  else if(e.type==='death')death(i);
  else if(e.type==='finish'){presentation.stop();for(let n=0;n<6;n++){visuals[n]=null;if(engine.players[n].hp<=0)continue;if(e.winner==='draw')idle(n);else play(n,engine.players[n].team===e.winner?'Victory':'Defeat',1.75);}$('announcement').textContent=adventure?(engine.previewReward()?'VITTORIA · +25 SHARDS (TEST)':'NESSUNA RICOMPENSA'):e.winner==='draw'?'PAREGGIO':e.winner===0?'VITTORIA DELLA TUA SQUADRA':'VITTORIA AVVERSARIA';}
 }ui();}
 function ui(){if(engine.players.length!==6)return;toolbar.querySelector('span').textContent=armed?'INGRESSO':Math.max(0,Math.ceil(engine.config.duration-engine.time))+' s';for(let i=0;i<6;i++){const p=engine.players[i],card=health[i];if(online){
   if(!engine.players[selected]?.hp)selected=engine.players.findIndex((q,j)=>j<3&&q.hp>0);
   card.classList.toggle('aim-selected',selected===i);
   card.classList.toggle('aim-target',engine.players[selected]?.nextTarget===i&&p.hp>0);
   const label=heroes[i].name;
   const key=p.hp+'/'+p.maxHp+label;
   if(card.dataset.status!==key){
    card.dataset.status=key;
    card.style.setProperty('--life',p.hp/p.maxHp*360+'deg');
    card.style.opacity=p.hp>0?'1':'.45';
    card.querySelector('span').textContent=p.hp>0?Math.ceil(p.hp):'KO';
    card.querySelector('small').textContent=label;
   }
  }else{card.style.opacity=p.hp>0?'1':'.4';card.querySelector('meter').max=p.maxHp;card.querySelector('meter').value=p.hp;card.querySelector('span').textContent=p.hp>0?`${Math.ceil(p.hp)} / ${p.maxHp}`:'KO';}if(i<3){const b=buttons[i],remaining=Math.max(0,p.cooldowns.skill-engine.time),used=p.used.armed||SINGLE_USE.has(p.skill)&&p.used.manualSkill,passive=!online&&!ACTIVE.has(p.skill);b.disabled=armed||!engine.canQueue(i,'skill')&&!engine.available(i,'skill')||!!p.queued;b.classList.toggle('skill-ready',!b.disabled&&!passive&&!used&&remaining===0);b.querySelector('b').textContent=p.hp<=0?'KO':passive?'Auto':used?'Usata':p.queued?'In coda':remaining>0?Math.ceil(remaining)+'s':'PRONTA';b.style.setProperty('--cooldown',Math.min(1,remaining/(p.skillCooldown??engine.config.skillCooldown))*360+'deg');}}document.body.dataset.rtState=engine.state;}
 buttons.forEach((b,i)=>b.onclick=async()=>{void presentation.unlock().catch(()=>{});engine.request(i,'skill');consume();});
 function reset(){cancelIntro();presentation.stop();engine.reset();visuals.fill(null);accumulator=0;last=performance.now();$('announcement').textContent='';for(let i=0;i<6;i++){const f=fighters[slots[i]],p=engine.players[i];f.model.position.x=p.x;f.model.position.z=p.z;f.model.rotation.y=f.baseYaw;f.model.rotation.z=0;f.companionVisible=true;idle(i);}frameCamera();beginIntro();armed=true;ui();}
 toolbar.querySelector('[data-action="reset"]').onclick=async()=>{await presentation.unlock();reset();};toolbar.querySelector('[data-action="team"]').onclick=()=>location.reload();toolbar.querySelector('[data-action="audio"]').onclick=async e=>{await presentation.unlock();muted=!muted;presentation.mute(muted);e.target.textContent=muted?'♪ Muto':'♪ Audio';};
 const timer=online?null:setInterval(()=>{const now=performance.now(),elapsed=(now-last)/1000;last=now;if(disposed||document.hidden)return;if(armed&&!inIntro()){armed=false;engine.start();accumulator=0;consume();}if(engine.state==='running'){accumulator+=elapsed*(adventure?speed:1);while(accumulator>=1/60&&engine.state==='running'){engine.step();consume();accumulator-=1/60;}}},16);
 const healthPoint=new T.Vector3();
 function positionHealth(){context.camera.updateMatrixWorld();for(let i=0;i<6;i++){const f=fighters[slots[i]],card=health[i];healthPoint.set(f.model.position.x,heroes[i].height+.28,f.model.position.z).project(context.camera);card.hidden=healthPoint.z<-1||healthPoint.z>1;card.style.left=(healthPoint.x*.5+.5)*100+'%';card.style.top=(-healthPoint.y*.5+.5)*100+'%';}}
 const projected=slots.map(()=>new T.Vector3());
 function drawLinks(){
  if(!links)return;
  context.camera.updateMatrixWorld();
  const w=stage.clientWidth/2,h=stage.clientHeight/2;
  if(!w||!h)return;
  for(let i=0;i<6;i++){
   const point=projected[i].copy(fighters[slots[i]].model.position);
   point.y+=.45;point.project(context.camera);point.x=(1+point.x)*w;point.y=(1-point.y)*h;
  }
  engine.players.forEach((p,i)=>{
   const line=health[i].line,j=engine.target(i),a=projected[i],b=projected[j];
   const active=p.action&&!p.action.done;
   if(!p.hp||!engine.players[j]?.hp||(!active&&i!==selected)||engine.state!=='running'){line.style.display='none';return;}
   const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;
   const gap=Math.min(22,len*.22)/len;
   const key=[a.x,a.y,b.x,b.y].map(Math.round).join(',')+':'+!!active+':'+(i===selected);
   if(line.style.display!=='none'&&line.dataset.last===key)return;
   line.dataset.last=key;line.style.display='';line.style.opacity=active?'.96':'.7';
   line.setAttribute('stroke-width',i===selected?'2.5':'1.8');
   line.setAttribute('stroke-dasharray',active?'none':'5 5');
   line.setAttribute('d',`M${a.x+dx*gap} ${a.y+dy*gap} Q${(a.x+b.x)/2-dy*.14} ${(a.y+b.y)/2+dx*.14} ${b.x-dx*gap} ${b.y-dy*gap}`);
  });
 }
 function draw(dt=1/60){if(engine.players.length!==6)return;if(resultView){resultView.draw();return;}hud.hidden=inIntro();if(inIntro())return;const visualTime=online?engine.presentationTime:engine.time;frameCamera();for(let i=0;i<6;i++){const p=engine.players[i],f=fighters[slots[i]],v=visuals[i];f.companionVisible=p.hp>0;f.model.position.x=p.x;f.model.position.z=p.z;if(p.hp>0&&engine.state==='running'){const q=engine.players[p.action?.target??engine.target(i)];const yaw=Math.atan2(q.x-p.x,q.z-p.z);
    const delta=yaw-f.model.rotation.y;
    f.model.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-20*dt));
    if(p.action&&!p.action.done){
     const t=Math.max(0,Math.min(1,(visualTime-p.action.time)/Math.max(.01,p.action.impactAt-p.action.time)));
     const step=.34*Math.sin(Math.PI*t);
     f.model.position.x+=Math.sin(yaw)*step;f.model.position.z+=Math.cos(yaw)*step;
    }}if(v&&f.actions[v.clip]){f.actions[v.clip].time=Math.min(f.actions[v.clip].getClip().duration,Math.max(0,visualTime-v.start)*v.rate);f.mixer.update(0);if(visualTime>=v.end&&!p.action&&p.hp>0){visuals[i]=null;idle(i);}}}presentation.draw(visualTime);if(!online)positionHealth();else drawLinks();}
 function visibility(){last=performance.now();}document.addEventListener('visibilitychange',visibility);
 window.realtimeReview={snapshot:()=>({state:engine.state,time:engine.time,winner:engine.winner,players:engine.players.map(p=>({hero:p.hero,team:p.team,hp:p.hp,action:p.action?.kind,target:p.action?.target,cooldowns:{...p.cooldowns}}))})};
 if(adventure){toolbar.querySelector('[data-action=team]').remove();}if(online){toolbar.querySelector('[data-action=reset]').remove();toolbar.querySelector('[data-action=team]').remove();buttons.forEach(b=>b.disabled=true);}else reset();return {draw,acceptSnapshot(s){if(online&&engine.accept(s)){consume();if(engine.state==='finished'&&engine.summary&&!resultView){links?.remove();hud.hidden=true;skillbar.hidden=true;toolbar.hidden=true;$('announcement').textContent='';resultView=showTeamResults({...context,summary:engine.summary,heroes,slots,play});}}},dispose(){disposed=true;resultView?.dispose();clearInterval(timer);document.removeEventListener('visibilitychange',visibility);presentation.dispose();library.clear();links?.remove();toolbar.remove();hud.remove();skillbar.remove();delete window.realtimeReview;}};
}
