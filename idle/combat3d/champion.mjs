import {portal} from './portal.mjs';
import {adventureAudio} from './adventure-audio.mjs?v=19';
import {adventureLanguage} from './adventure-language.mjs?v=22';
const $=s=>document.querySelector(s),send=m=>parent.postMessage(m,location.origin);
const names={
 it:['I tuoi campioni','Entra in avventura','Indietro','Connessione non disponibile'],
 en:['Your champions','Enter adventure','Back','Connection unavailable'],
 es:['Tus campeones','Entrar en la aventura','Atrás','Sin conexión'],
 de:['Deine Helden','Abenteuer starten','Zurück','Keine Verbindung'],
 ja:['所持英雄','冒険開始','戻る','接続できません'],
 ko:['내 영웅','모험 시작','뒤로','연결할 수 없음'],
 zh:['我的英雄','进入冒险','返回','连接失败']
};
let t,cards,selected,labels,words,reduced,stage,serial=0,delay,timer,busy=false,sort=0;
const slot=$('.model-slot'),list=$('.cards'),enter=$('.enter-button');

const artPath=c=>'../assets/'+c.art.split('/').map(encodeURIComponent).join('/');
function dispose(){
 clearTimeout(delay);serial++;stage?.dispose();stage=null;
}
function display(c){
 const token=++serial;
 clearTimeout(delay);
 slot.setAttribute('aria-busy','true');
 slot.querySelector('canvas')?.setAttribute('hidden','');
 delay=setTimeout(async()=>{
  try{
   const {preview}=await import('./champion-preview.mjs?v=21');
   if(serial!==token)return;
   stage??=preview(slot,reduced);
   await stage.show(c.hero);

  }catch(e){if(serial===token)console.warn('Preview unavailable',e);}finally{if(serial===token)slot.removeAttribute('aria-busy');}
 },100);
}
function select(c){
 if(busy)return;
 const changed=selected?.hero!==c.hero;
 selected=c;
 $('.champion-details h2').textContent=c.name;
 $('.stars').textContent='✦'.repeat(c.stage)+'  ·  '+t.stage+' '+c.stage;
 $('.champion-title').textContent=c.skill;
 $('.selected-caption').textContent=c.name+'  ·  '+c.skill;
 document.querySelectorAll('.stats dd').forEach((el,i)=>el.textContent=[c.attack,c.crit+'%',c.hp][i]);
 for(const el of list.children){
  const active=el.dataset.id===c.id;
  el.setAttribute('aria-pressed',String(active));el.classList.toggle('is-selected',active);
  if(active)list.scrollLeft=el.offsetLeft-(list.clientWidth-el.offsetWidth)/2;
 }
 $('.swipe-hint span').textContent=(cards.indexOf(c)+1)+' / '+cards.length;
 if(changed)display(c);
}
function roster(){
 list.replaceChildren();
 for(const c of cards){
  const b=document.createElement('button'),img=new Image(),name=document.createElement('span');
  b.dataset.id=c.id;b.className='champion-card';b.type='button';
  img.src=artPath(c);img.alt=c.name;img.decoding='async';img.className='card-image';
  name.className='card-name';name.textContent=c.name;
  b.append(img,name);b.onclick=()=>select(c);list.append(b);
 }
 select(selected||cards[0]);
}
function step(n){select(cards[(cards.indexOf(selected)+n+cards.length)%cards.length]);}
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
$('.sort').onclick=()=>{
 if(busy)return;
 sort=sort===-1?1:-1;cards.sort((a,b)=>sort*(a.attack-b.attack));
 $('.sort span').textContent=sort<0?'↓':'↑';roster();
};
$('.back-button').onclick=()=>{if(!busy)send('back');};
enter.onclick=async()=>{
 if(busy||!selected)return;
 busy=true;enter.disabled=true;enter.firstElementChild.textContent='…';
 parent.krAdventureSound?.stop();
 parent.krAdventureSound=adventureAudio();
 parent.krAdventureSound.start();
 await portal('entry',artPath(selected),words[1]);
 clearInterval(timer);document.body.classList.add('departing');dispose();send('enter:'+selected.id);
};
function quota(q){
 clearInterval(timer);
 const status=$('.rewards-status'),count=$('.rewards-count'),reset=$('.rewards-reset');
 status.replaceChildren();reset.textContent='';count.textContent='—';
 if(q.error){
  const retry=document.createElement('button');retry.textContent=labels[4];
  retry.onclick=()=>send('quota');status.append(retry);return;
 }
 if(q.practice){status.textContent=labels[3];return;}
 count.textContent=q.remaining+' / 2';
 if(!q.remaining)status.textContent=labels[2];
 const until=Date.now()+q.resetAt-q.now;
 function tick(){
  const s=Math.ceil((until-Date.now())/1000);
  if(s<=0){clearInterval(timer);count.textContent='…';send('quota');return;}
  reset.textContent=labels[1]+' '+[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,'0')).join(':');
 }
 timer=setInterval(tick,1000);tick();
}
addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin)return;
 const {type,payload:p}=e.data||{};
 if(type==='init'&&!cards){
  ({cards,labels,reduced}=p);words=names[p.lang]||names.en;
  document.documentElement.lang=p.lang;
  t=adventureLanguage(p.lang);document.title=p.title;
  for(const c of cards)c.name=t.hero(c.hero);
  document.querySelectorAll('.stats dt').forEach((el,i)=>el.textContent=[t.atk,t.crit,t.hp][i]);
  $('.sort').firstChild.textContent=t.atk+' ';
  for(const [selector,text] of [['main',p.title],['.rewards',labels[0]],['.champion',p.title],['.model-slot',t.preview],['.sort',t.sort],['.cards',words[0]],['#prev',t.previous],['#next',t.next]]){
   $(selector).setAttribute('aria-label',text);
  }
  const [title,subtitle]=p.title.split(' · ');
  $('.heading h1').textContent=title;$('.heading p').textContent=p.info.split(' · ')[0];
  $('.back-button').setAttribute('aria-label',words[2]);
  $('.rewards-main span:last-child').textContent=labels[0];
  $('.eyebrow').textContent=subtitle;$('#roster-title').textContent=words[0];
  $('.adventure-info').textContent=p.info;enter.firstElementChild.textContent=words[1];
  $('main').hidden=false;roster();
 }else if(type==='quota')quota(p);
 else if(type==='resume'||type==='offline'){
  parent.krAdventureSound?.stop();parent.krAdventureSound=null;
  document.body.classList.remove('departing');busy=false;enter.disabled=false;enter.firstElementChild.textContent=words[1];
  $('.selected-caption').textContent=type==='offline'?words[3]:selected.name+'  ·  '+selected.skill;
  if(type==='offline')send('quota');
  display(selected);
 }
});
addEventListener('pagehide',()=>{clearInterval(timer);dispose();});
send('ready');
