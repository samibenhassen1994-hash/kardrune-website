export const ENERGY={zeus:'thunder_cast',ares:'fire_cast',hades:'dark_cast',poseidon:'water_cast',apollo:'light_cast',athena:'light_cast',sam:'light_cast',nyra:'wind_cast',neris:'water_cast'};
export function selectPresentationClip(actions,skill,c){if(c.motionId)return c.motionId;if(c.animation)return c.animation;const specific={D1:'DivineJudgment',D2:'SovereignTide',D3:'ShadowPact',D4:'Parry',D5:'WarFury',D6:'HealingLight'}[skill.id];if(specific&&actions[specific])return specific;if(c.target==='self')return /shield/.test(skill.vfx)&&actions.Parry?'Parry':actions.Idle?'Idle':'Waiting';return actions.Attack?'Attack':actions.Cast2?'Cast2':'Waiting';}
export function defaults(registry,hero,skillId){
 const s=registry.skills.find(s=>s.id===skillId);if(!s)throw Error('Skill sconosciuta');
 return {...s.presentation,animation:'',motionId:'',cutin:!!registry.characters.find(h=>h.id===hero)?.cutin,energy:ENERGY[hero]||'charge',cutinGain:.7,castGain:.3,impactGain:.4,castAt:.8,chargeAt:.15,vfxAt:s.id==='D1'?.95:1.1};
}
export function validateConfig(r,c,heroId=null){
 if(!c||typeof c!=='object'||Array.isArray(c))throw Error('Configurazione non valida');
 c={...c,animation:c.animation??'',motionId:c.motionId??''};
 if(typeof c.motionId!=='string'||(c.motionId&&!(r.motions||[]).some(m=>m.id===c.motionId)))throw Error('Movimento non presente nel catalogo comune');
 if(typeof c.animation!=='string'||(c.animation&&!r.characters.some(h=>(!heroId||h.id===heroId)&&h.animations.includes(c.animation))))throw Error('Animazione non disponibile per il personaggio');
 const limits={rate:[.5,2.5],impact:[.4,3],duration:[.8,60],volume:[0,1],effectSize:[1,7],cutinGain:[0,1],castGain:[0,.6],impactGain:[0,.6],castAt:[0,2.9],chargeAt:[0,2],vfxAt:[0,3]};
 for(const [key,[min,max]]of Object.entries(limits))if(!Number.isFinite(c[key])||c[key]<min||c[key]>max)throw Error('Valore non valido: '+key);
 if(c.duration<c.impact+.2||c.castAt>c.impact||c.chargeAt>c.castAt||c.vfxAt>c.duration-.1)throw Error('Ordine temporale non valido');
 if(!['self','target'].includes(c.target)||typeof c.cutin!=='boolean'||c.kind!=='effect_preview')throw Error('Tipo presentazione non valido');
 if(!r.catalog.vfx.some(v=>v.bundled&&v.id===c.effect))throw Error('VFX non disponibile');
 for(const k of ['castSound','impactSound','energy'])if(!r.catalog.audio.some(s=>s.bundled&&s.id===c[k]))throw Error('Audio non disponibile: '+k);
 const keys=[...Object.keys(limits),'effect','target','cutin','kind','castSound','impactSound','energy','animation','motionId'];
 return Object.fromEntries(keys.map(k=>[k,c[k]]));
}
export function parseConfigs(r,text){
 const doc=JSON.parse(text);if(doc.version!==1||!doc.configs||typeof doc.configs!=='object'||Array.isArray(doc.configs)||Object.keys(doc.configs).length>1000)throw Error('Formato configurazioni non valido');
 const configs=Object.create(null);
 for(const [key,value] of Object.entries(doc.configs)){
  const [card,skill,...rest]=key.split('/');if(rest.length||!r.cards.find(c=>c.id===card)?.eligibleSkills.includes(skill))throw Error('Carta/skill non valida: '+key);
  configs[key]=validateConfig(r,value,r.cards.find(c=>c.id===card).hero);
 }
 return configs;
}
export function cutinLayers(hero,c){
 return [{at:0,sound:'sword_swing_02',gain:.22*c.cutinGain,length:.42,rate:.85,filter:'highpass',frequency:180},
 {at:0,sound:'explosion_big_01',gain:.28*c.cutinGain,length:.65,rate:.65,filter:'lowpass',frequency:220},
 {at:0,sound:c.energy||ENERGY[hero]||'charge',gain:.27*c.cutinGain,length:.6,rate:hero==='hades'?.75:1,filter:'lowpass',frequency:5200}];
}
export function sequenceCues(hero,c){return [...cutinLayers(hero,c),{at:c.chargeAt,sound:'charge',gain:.12,length:Math.min(.5,c.castAt-c.chargeAt)}, {at:c.castAt,sound:c.castSound,gain:c.castGain,length:.4},{at:c.impact,sound:c.impactSound,gain:c.impactGain,length:.6}];}
