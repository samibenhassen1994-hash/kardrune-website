import {validateConfig,cutinLayers,sequenceCues} from './presentation-config.mjs';
import {emptyProfiles,resolveProfile,updateProfile,parseProfiles,SKILL_FIELDS} from './skill-profiles.mjs';
import {createLabAudio} from './lab-audio.mjs';
import {createLabScene} from './lab-scene.mjs';
const $=id=>document.getElementById(id),stage=document.querySelector('.arena');
const registry=await fetch('skill-registry.json').then(r=>{if(!r.ok)throw Error('Registro mancante');return r.json();});
registry.motions=(await fetch('motion-catalog.json').then(r=>{if(!r.ok)throw Error('Catalogo movimenti mancante');return r.json();})).clips;
const fields=['motionId','rate','volume','energy','cutinGain','castSound','impactSound','castGain','impactGain','chargeAt','castAt','vfxAt','impact','duration','effectSize','effect','target'];
const strings=new Set(['motionId','energy','castSound','impactSound','effect','target']);let profiles=emptyProfiles(),scene,hero,skill,cfg,busy=false,loading=false,generation=0;
const audio=createLabAudio(registry),storageKey='kardrune-skill-lab-v2';
function migrationNotice(warnings=[],migrated=false){$('migration-note').textContent=warnings.length?'Migrazione: '+warnings.join(' ')+(migrated?' Le alternative sono nel backup del JSON; il salvataggio v1 originale è conservato.':''):migrated?'Configurazioni precedenti migrate: effetti per skill e movimenti per personaggio. Originali conservati nel backup.':'';}
try{const saved=localStorage.getItem(storageKey),legacy=localStorage.getItem('kardrune-skill-lab-v1');if(saved||legacy){const result=parseProfiles(registry,saved||legacy);profiles=result.profiles;migrationNotice(result.warnings,!saved);if(!saved)localStorage.setItem(storageKey,JSON.stringify(profiles));}}catch(e){migrationNotice(['Salvataggio non valido: '+e.message+'. Originale conservato; nessun dato cancellato.']);}
const doc=()=>JSON.stringify(profiles,null,2);
function status(s){$('status').textContent=s;}
function controls(){for(const id of ['character','skill','motion-search','import','restore','restore-motion',...fields])$(id).disabled=loading||busy;$('play').disabled=loading||busy||!hero?.model;$('preview-animation').disabled=loading||busy||!hero?.model;$('cutin-audio').disabled=loading||busy;}
function stop(){generation++;audio.stop();scene?.stop();busy=false;controls();}
function error(e){status(e.message||String(e));console.error(e);}
function setFields(){renderMotions();for(const id of fields)$(id).value=cfg[id];}
function getFields(){return validateConfig(registry,{...cfg,...Object.fromEntries(fields.map(id=>[id,strings.has(id)?$(id).value:Number($(id).value)]))},hero.id);}
function save(message){try{localStorage.setItem(storageKey,doc());status(message||'Profili salvati. Esporta JSON per conservarli in un file.');}catch{status('Memoria browser non disponibile: usa Salva JSON.');}}
for(const id of ['energy','castSound','impactSound'])$(id).replaceChildren(...registry.catalog.audio.filter(x=>x.bundled).map(x=>new Option(x.id+' · '+x.pack,x.id)));
$('effect').replaceChildren(...registry.catalog.vfx.filter(x=>x.bundled).map(x=>new Option(x.id,x.id)));
$('character').replaceChildren(...registry.characters.filter(h=>h.model).map(h=>new Option(h.name,h.id)));$('character').value='zeus';
$('skill').replaceChildren(...registry.skills.map(s=>new Option(s.name+' · '+s.id,s.id)));$('skill').value='D1';
function motionLabel(){const m=registry.motions.find(m=>m.id===cfg.motionId);return m?m.source+' · '+m.name:scene.clipFor(skill,cfg);}
function renderMotions(){const filter=$('motion-search').value.toLowerCase();const items=registry.motions.filter(m=>m.id===cfg?.motionId||[m.name,m.source,...m.origins.map(o=>o.name)].join(' ').toLowerCase().includes(filter));$('motionId').replaceChildren(new Option('Automatica / assegnazione precedente',''),...items.map(m=>new Option(m.source+' · '+m.name+' · '+m.duration.toFixed(2)+' s',m.id)));if(cfg)$('motionId').value=cfg.motionId;}
$('motion-search').oninput=renderMotions;
function describe(){
 $('animation-info').textContent=registry.motions.length+' movimenti nel catalogo comune · '+motionLabel()+'. La scelta segue la skill, anche cambiando personaggio. Spostamento orizzontale centrato per la prova.';
 $('skill-scope').textContent='Effetti e audio di '+skill.name+': condivisi da tutti i personaggi e da tutte le evoluzioni.';
 $('motion-scope').textContent='Adattamenti dei tempi e audio del cut-in: solo '+hero.name+' con '+skill.name+'.';
 $('description').textContent=skill.description;$('trigger').textContent=skill.trigger+' · '+skill.limit;$('scene-name').textContent=hero.name+' · '+skill.name;
 $('availability').textContent='Anteprima libera: non assegna skill alle carte e non cambia le regole del gioco. Le passive restano passive. Aspetto delle evoluzioni ancora da approvare.';
}
async function prepare(){await scene.prepareMotion(registry.motions.find(m=>m.id===cfg.motionId));cfg.duration=Math.max(cfg.duration,scene.durationFor(skill,cfg));setFields();describe();await audio.preload(sequenceCues(hero.id,cfg).map(c=>c.sound));await scene.preload(hero,cfg,skill);}
function resolve(){skill=registry.skills.find(s=>s.id===$('skill').value);cfg=resolveProfile(registry,profiles,hero.id,skill.id);setFields();}
async function selectSkill(){stop();loading=true;controls();try{resolve();await prepare();status('Pronto: movimento ed effetti seguono la skill; il personaggio serve per la prova.');}catch(e){error(e);}finally{loading=false;controls();}}
async function selectCharacter(){stop();loading=true;controls();$('loading').hidden=false;try{hero=registry.characters.find(h=>h.id===$('character').value);await scene.setActors(hero,registry.characters.find(h=>h.id===(hero.id==='zeus'?'sam':'zeus')));await selectSkill();}catch(e){error(e);}finally{loading=false;$('loading').hidden=true;controls();}}
for(const id of fields)$(id).onchange=async()=>{if(loading||busy)return;stop();try{const value=strings.has(id)?$(id).value:Number($(id).value);profiles=updateProfile(registry,profiles,hero.id,skill.id,id,value);resolve();save(SKILL_FIELDS.includes(id)?'Profilo condiviso salvato per '+skill.name+' su tutti i personaggi.':'Adattamento salvato per '+hero.name+' / '+skill.name+' su tutte le evoluzioni.');loading=true;controls();await prepare();}catch(e){status(e.message);setFields();}finally{loading=false;controls();}};
async function run(onlyAudio){const token=++generation;busy=true;controls();try{await audio.unlock();cfg=getFields();await prepare();if(token!==generation)return;const cues=onlyAudio?cutinLayers(hero.id,cfg):sequenceCues(hero.id,cfg);audio.play(cues,cfg.volume);if(!onlyAudio)scene.start(hero,skill,cfg);else setTimeout(()=>{if(token===generation){busy=false;controls();}},800);stage.dataset.audioCues=String(cues.length);status(onlyAudio?'Cut-in audio · 650 ms · tre strati':'Anteprima: '+skill.name+' · '+hero.name);}catch(e){busy=false;error(e);controls();}}
$('preview-animation').onclick=()=>{stop();try{cfg=getFields();busy=true;controls();scene.previewAnimation(skill,{...cfg,motionLabel:motionLabel()});status('Solo animazione: '+motionLabel()+' · senza cut-in, VFX o audio.');}catch(e){busy=false;controls();error(e);}};
$('play').onclick=()=>run(false);$('cutin-audio').onclick=()=>run(true);$('stop').onclick=stop;$('character').onchange=selectCharacter;$('skill').onchange=selectSkill;
$('restore').onclick=async()=>{delete profiles.skills[skill.id];save();await selectSkill();};
$('restore-motion').onclick=async()=>{if(profiles.characters[hero.id])delete profiles.characters[hero.id][skill.id];save();await selectSkill();};
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([doc()],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='kardrune-skill-profiles-v2.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);save();};
$('import').onchange=async()=>{try{const f=$('import').files[0];if(!f)return;if(f.size>1000000)throw Error('File troppo grande');const result=parseProfiles(registry,await f.text());profiles=result.profiles;migrationNotice(result.warnings,!!profiles.migration);save();await selectSkill();status('Profili importati: effetti condivisi e movimenti per personaggio.');}catch(e){status('Importazione rifiutata: '+e.message);}finally{$('import').value='';}};
$('counts').textContent=`${registry.counts.characters} personaggi · ${registry.counts.cards} carte · ${registry.counts.skills} skill · ${registry.counts.models} modelli · ${registry.counts.vfx} VFX analizzati · ${registry.counts.audio} suoni analizzati`;
for(const h of registry.characters){const tr=document.createElement('tr');for(const value of [h.name,h.model||'MANCANTE',({available:'Disponibile',not_needed:'Non necessaria nella presentazione',missing:'Mancante / da confermare'})[h.weapon.status],h.rigStructural?'Struttura sì; deformazioni da approvare':'Mancante',h.animations.join(', ')||'Mancanti',h.cutin?'Disponibile':'Mancante']){const td=document.createElement('td');td.textContent=value;tr.append(td);}if(h.cutin){const a=document.createElement('a');a.href=h.cutin;a.target='_blank';a.rel='noopener';a.textContent='Vedi cut-in';tr.lastElementChild.replaceChildren(a);}$('inventory-body').append(tr);}
for(const s of registry.skills){const article=document.createElement('article'),h=document.createElement('strong'),p=document.createElement('p'),meta=document.createElement('p');h.textContent=s.id+' · '+s.name;p.textContent=s.description+' '+s.limit;meta.textContent=s.trigger+' · '+s.presentation.effect+' · '+s.presentation.castSound+' / '+s.presentation.impactSound;article.append(h,p,meta);$('skill-inventory').append(article);}
$('inventory-toggle').onclick=()=>{$('inventory').showModal();stop();};$('close-inventory').onclick=()=>$('inventory').close();
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});window.addEventListener('pagehide',e=>{stop();if(!e.persisted){audio.dispose();scene?.dispose();}});window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
try{scene=await createLabScene(stage,()=>{audio.stop();busy=false;controls();});await selectCharacter();document.body.dataset.ready='true';}catch(e){$('loading').textContent='Caricamento fallito: '+e.message;error(e);}
