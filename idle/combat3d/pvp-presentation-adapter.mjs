// Boundary only: trusted server snapshot -> rendering data. No RNG, damage, HP defaults or balance logic.
// This module is NOT wired to live PvP. Ownership/authentication remains the server's responsibility.
export function translateEvent(e){
 if(!e||!Number.isInteger(e.eventId)||e.eventId<1||typeof e.kind!=='string')throw Error('Evento autorevole non valido');
 const actor=e.source??e.actor,target=e.target;
 if(![-1,0,1].includes(actor)||![-1,0,1].includes(target))throw Error('Partecipante evento non valido');
 for(const k of ['damage','heal','hp','hpBefore','hpAfter','blocked'])if(e[k]!==undefined&&!(k==='hp'&&e.kind==='round_end'&&Array.isArray(e.hp)&&e.hp.length===2&&e.hp.every(v=>Number.isInteger(v)&&v>=0))&&(!Number.isFinite(e[k])||e[k]<0))throw Error('Valore evento non valido: '+k);
 return {...structuredClone(e),actor,target,amount:e.heal??e.damage??e.blocked??null,presentationOnly:true};
}
export function preparePresentation(r,{cards,ownedIds,result}){
 if(!Array.isArray(cards)||cards.length!==2||!Array.isArray(ownedIds)||!result||!Array.isArray(result.log))throw Error('Snapshot incompleto');
 for(const field of ['startHp','maxHp'])if(!Array.isArray(result[field])||result[field].length!==2||result[field].some(n=>!Number.isInteger(n)||n<=0))throw Error('HP autorevoli mancanti');
 const fighters=cards.map((card,i)=>{
  const entry=r.cards.find(c=>c.id===card.id);
  if(!entry||!ownedIds.includes(card.id)||entry.stage!==card.stage||!entry.eligibleSkills.includes(card.skillId))throw Error('Carta, evoluzione o skill non posseduta/non valida');
  if(!Number.isInteger(card.attack)||card.attack<1||card.attack>100||!Number.isInteger(card.crit)||card.crit<0||card.crit>25||result.startHp[i]>result.maxHp[i])throw Error('Statistiche autorevoli mancanti/non valide');
  const hero=r.characters.find(h=>h.id===entry.hero);
  return {...structuredClone(card),hp:result.startHp[i],maxHp:result.maxHp[i],model:entry.model,weapon:structuredClone(hero.weapon),companion:hero.companion??null,animations:[...hero.animations],readyForPvP:entry.readyForPvP,visualEvolutionVerified:entry.visualEvolutionVerified};
 });
 let previous=0;const events=result.log.map(e=>{if(e.eventId<=previous)throw Error('Eventi duplicati o fuori ordine');previous=e.eventId;if(e.skillId&&!r.skills.some(s=>s.id===e.skillId))throw Error('Skill evento sconosciuta');return translateEvent(e);});
 return {fighters,events,authoritative:true,liveIntegrationEnabled:false};
}
