import {defaults,validateConfig,parseConfigs} from './presentation-config.mjs';
// No card IDs or evolution keys: presentation does not grant/equip gameplay abilities.
export const SKILL_FIELDS=['motionId','effect','target','effectSize','volume','castSound','impactSound','castGain','impactGain'];
export const CHARACTER_FIELDS=['animation','rate','energy','cutinGain','chargeAt','castAt','vfxAt','impact','duration'];
export const emptyProfiles=()=>({version:2,skills:{},characters:{}});
function identify(r,hero,skill){if(!r.characters.some(h=>h.id===hero)||!r.skills.some(s=>s.id===skill))throw Error('Personaggio o skill sconosciuta');}
export function resolveProfile(r,p,hero,skill){identify(r,hero,skill);return validateConfig(r,{...defaults(r,hero,skill),...p.skills[skill],...p.characters[hero]?.[skill]},hero);}
export function updateProfile(r,p,hero,skill,field,value){identify(r,hero,skill);const next=structuredClone(p);const fields=SKILL_FIELDS.includes(field)?SKILL_FIELDS:CHARACTER_FIELDS.includes(field)?CHARACTER_FIELDS:null;if(!fields)throw Error('Campo sconosciuto');const cfg=validateConfig(r,{...resolveProfile(r,p,hero,skill),[field]:value},hero);
 if(fields===SKILL_FIELDS){next.skills[skill]={...next.skills[skill],[field]:cfg[field]};}else{next.characters[hero]??={};next.characters[hero][skill]={...next.characters[hero][skill],[field]:cfg[field]};}return next;
}
function object(v){return v&&typeof v==='object'&&!Array.isArray(v);}
function cleanFields(raw,allowed){if(!object(raw)||Object.keys(raw).some(k=>!allowed.includes(k)))throw Error('Campi del profilo non validi');return {...raw};}
export function parseProfiles(r,text){const raw=JSON.parse(text);if(!object(raw))throw Error('Formato profili non valido');
 if(raw.version===1){const legacy=parseConfigs(r,text),p=emptyProfiles(),warnings=[],owners={};
  // Deterministic precedence: first sorted card (lowest evolution for each hero).
  // Every alternative remains in legacyConfigs; the old localStorage key is untouched.
  for(const [key,c]of Object.entries(legacy).sort(([a],[b])=>a.localeCompare(b))){const [card,skill]=key.split('/'),hero=r.cards.find(e=>e.id===card).hero;const shared=Object.fromEntries(SKILL_FIELDS.map(k=>[k,c[k]])),motion=Object.fromEntries(CHARACTER_FIELDS.map(k=>[k,c[k]]));
   if(!p.skills[skill]){p.skills[skill]=shared;owners[skill]=key;}else if(JSON.stringify(p.skills[skill])!==JSON.stringify(shared))warnings.push(`Effetti ${skill}: mantenuti da ${owners[skill]}; alternativa ${key} conservata nel backup.`);
   p.characters[hero]??={};if(!p.characters[hero][skill])p.characters[hero][skill]=motion;else if(JSON.stringify(p.characters[hero][skill])!==JSON.stringify(motion))warnings.push(`Movimento ${hero}/${skill}: mantenuta la prima evoluzione; alternativa ${key} conservata nel backup.`);
  }p.migration={legacyConfigs:legacy,warnings};return {profiles:p,warnings};
 }
 if(raw.version!==2||!object(raw.skills)||!object(raw.characters)||Object.keys(raw.skills).length>36||Object.keys(raw.characters).length>15)throw Error('Formato profili v2 non valido');
 const p=emptyProfiles();for(const [skill,c]of Object.entries(raw.skills)){if(!r.skills.some(s=>s.id===skill))throw Error('Skill sconosciuta');p.skills[skill]=cleanFields(c,SKILL_FIELDS);}
 for(const [hero,entries]of Object.entries(raw.characters)){if(!r.characters.some(h=>h.id===hero)||!object(entries)||Object.keys(entries).length>36)throw Error('Personaggio non valido');p.characters[hero]={};for(const [skill,c]of Object.entries(entries)){identify(r,hero,skill);p.characters[hero][skill]=cleanFields(c,CHARACTER_FIELDS);}}
 for(const s of r.skills)for(const h of r.characters)if(p.skills[s.id]||p.characters[h.id]?.[s.id])resolveProfile(r,p,h.id,s.id);
 if(raw.migration){if(!object(raw.migration)||!object(raw.migration.legacyConfigs))throw Error('Backup migrazione non valido');const check=parseProfiles(r,JSON.stringify({version:1,configs:raw.migration.legacyConfigs}));p.migration=check.profiles.migration;}
 return {profiles:p,warnings:p.migration?.warnings||[]};
}
