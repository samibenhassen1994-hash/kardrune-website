import {compatible,ACTIVE} from './realtime-engine.mjs';
export const TEAM_SLOTS=['hero','ally1','ally2','zeus','enemy1','enemy2'];
export const canonical=id=>({atena:'athena',ade:'hades'}[id]||id);
export async function chooseTeam(roster){
 const registry=await fetch('skill-registry.json').then(r=>r.json());
 const panel=document.createElement('section');panel.className='team-picker';panel.setAttribute('aria-label','Selezione squadra');
 panel.innerHTML='<h1>Schiera la tua squadra</h1><p>Scegli 3 avatar · Battaglia simultanea contro il bot</p><div class="team-cards"></div><footer><strong aria-live="polite">0 / 3</strong><button disabled>Entra nell’arena</button></footer>';
 document.body.append(panel);const selected=new Set(),skills={};
 let saved=[];try{saved=JSON.parse(sessionStorage.getItem('kardrune-team')||'[]');}catch{}
 for(const [id,[name]]of Object.entries(roster)){
  const hero=registry.characters.find(h=>h.id===canonical(id)),valid=registry.skills.filter(s=>compatible(hero.id,s.id));
  skills[id]=(valid.find(s=>ACTIVE.has(s.id))||valid[0]).id;
  const card=document.createElement('article');card.className='team-card';
  const button=document.createElement('button');button.type='button';button.setAttribute('aria-pressed','false');
  const img=new Image();img.src=hero.cutin;img.alt=name;button.append(img);const label=document.createElement('strong');label.textContent=name;button.append(label);
  const select=document.createElement('select');select.setAttribute('aria-label','Skill di '+name);select.replaceChildren(...valid.map(s=>new Option(s.name+(ACTIVE.has(s.id)?'':' · passiva'),s.id)));select.value=skills[id];select.onchange=()=>skills[id]=select.value;
  button.onclick=()=>{if(selected.has(id))selected.delete(id);else if(selected.size<3)selected.add(id);for(const c of panel.querySelectorAll('[data-hero]')){const on=selected.has(c.dataset.hero);c.classList.toggle('selected',on);c.querySelector('button').setAttribute('aria-pressed',String(on));}panel.querySelector('footer strong').textContent=selected.size+' / 3';panel.querySelector('footer button').disabled=selected.size!==3;};
  card.dataset.hero=id;card.append(button,select);panel.querySelector('.team-cards').append(card);
 }
 for(const id of saved.slice(0,3))panel.querySelector(`[data-hero="${Object.hasOwn(roster,id)?id:''}"] button`)?.click();
 return new Promise(resolve=>{panel.querySelector('footer button').onclick=()=>{const allies=[...selected];sessionStorage.setItem('kardrune-team',JSON.stringify(allies));const pool=Object.keys(roster);for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}const all=[...allies,...pool.slice(0,3)];panel.remove();resolve({ids:Object.fromEntries(TEAM_SLOTS.map((s,i)=>[s,all[i]])),skills:all.map(id=>skills[id])});};});
}
