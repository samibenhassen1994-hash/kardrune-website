import {adventureLanguage} from './adventure-language.mjs?v=22';
const words={
 it:['Rovine nel bosco','Tu','Gruppo','Forzieri','Estrazione'],
 en:['Forest Ruins','You','Party','Chests','Extraction'],
 es:['Ruinas del bosque','Tú','Grupo','Cofres','Extracción'],
 de:['Waldruinen','Du','Gruppe','Truhen','Ausgang'],
 ja:['森の遺跡','自分','パーティー','宝箱','脱出'],
 ko:['숲 유적','나','파티','상자','탈출'],
 zh:['森林遗迹','你','队伍','宝箱','撤离']
};
export function explorationMap(game,lang){
 const [title,...labels]=words[lang]||words.en;
 const map=document.getElementById('map'),body=document.body;
 const veil=document.createElement('div');veil.id='atlas';
 const heading=document.createElement('strong');heading.textContent=title;
 const exit=document.createElement('button');exit.textContent='×';exit.type='button';exit.setAttribute('aria-label',adventureLanguage(lang).close);
 const legend=document.createElement('div');
 for(const [i,name] of labels.entries()){
  const entry=document.createElement('span');entry.textContent=['● ','● ','▣ ','⇧ '][i]+name;legend.append(entry);
 }
 veil.append(heading,exit,legend);body.append(veil);veil.hidden=true;
 const pins=game.chests.map(c=>{
  const n=document.createElement('i');n.className='cachePin';
  n.style.left=(c.x+30)/.6+'%';n.style.top=(30-c.z)/.6+'%';
  map.append(n);return n;
 });
 map.tabIndex=0;map.setAttribute('role','button');map.setAttribute('aria-label',title);
 function update(){
  if(veil.hidden)return;
  pins.forEach((pin,i)=>{if(pin.hidden!==game.chests[i].opened)pin.hidden=game.chests[i].opened;});
 }
 function toggle(open){
  body.classList.toggle('atlasOpen',open);veil.hidden=!open;
  map.setAttribute('aria-expanded',String(open));update();
 }
 const close=()=>toggle(false);
 map.onclick=()=>toggle(veil.hidden);
 map.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();toggle(veil.hidden);}};
 veil.onclick=close;
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!veil.hidden)close();});
 return {update,close};
}
