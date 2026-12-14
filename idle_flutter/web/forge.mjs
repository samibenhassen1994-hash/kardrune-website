import {adventureLanguage} from './combat3d/adventure-language.mjs?v=22';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const slot=k=>$('[data-slot="'+k+'"]'),put=(k,v)=>slot(k).textContent=v;
const send=value=>parent.postMessage(value,location.origin);
const colors=['green','blue','red'],stats=['ATK','CRT','SKILL'];
let p,t,page=0;
function portrait(box,c,caption){
 const holder=box.querySelector('.portrait-art');
 if(!c){holder.replaceChildren();return;}
 const src='assets/'+c.art.split('/').map(encodeURIComponent).join('/');
 if(holder.firstChild?.getAttribute('src')!==src){
  const img=new Image();img.src=src;img.alt=t.hero(c.hero);holder.replaceChildren(img);
 }
 box.querySelectorAll('.orb').forEach((el,i)=>el.textContent=[c.attack,c.crit+'%',c.hp][i]);
 box.querySelector('.short').textContent=caption;
 box.setAttribute('aria-label',t.hero(c.hero)+' '+t.stage+' '+c.stage+' '+c.skill);
}
function active(el,on,disabled){
 el.classList.toggle('active',on);el.setAttribute('aria-pressed',String(on));el.disabled=disabled;
}
function roster(){
 const pages=Math.max(1,Math.ceil(p.cards.length/4));
 page=(page+pages)%pages;
 put('page-indicator',(page+1)+' / '+pages);
 for(const b of all('.arrow,.side-arrow'))b.disabled=p.locked||pages<2;
 all('.roster-card').forEach((box,i)=>{
  const c=p.cards[page*4+i];
  box.style.visibility=c?'visible':'hidden';
  active(box,c?.id===p.id,!c||p.locked);
  if(c){portrait(box,c,t.hero(c.hero));box.onclick=()=>send(c.id);}
 });
}
function render(data){
 const changed=data.id!==p?.id;
 p=data;t=adventureLanguage(p.lang);
 document.documentElement.lang=p.lang;
 const l=p.labels,c=p.cards.find(x=>x.id===p.id),skill=p.stat==='SKILL',crit=p.stat==='CRT';
 if(changed)page=Math.max(0,Math.floor(p.cards.indexOf(c)/4));
 $('main').hidden=false;
 document.title=l.FORGE;
 put('forge-logo',l.FORGE);
 $('.featured').style.visibility=c?'visible':'hidden';
 portrait($('.featured'),c,c?.skill);
 put('character-name',c?t.hero(c.hero):'—');
 put('character-subtitle',c?t.stage+' '+c.stage:'—');
 [t.atk,t.crit,t.hp].forEach((name,i)=>{
  put('stat-'+(i+1)+'-label',name);
  put('stat-'+(i+1)+'-value',c?[c.attack,c.crit+'%',c.hp][i]:'—');
 });
 all('.key-row').forEach((el,i)=>{
  const k=colors[i],on=p.color===k;
  el.classList.toggle('selected-key',on);
  el.setAttribute('aria-pressed',String(on));el.setAttribute('aria-label',t[k]+' '+(p.keys?.[k]??0));
  put('key-'+(i+1)+'-value',p.keys?.[k]??0);
  el.onclick=()=>{if(!p.locked)send(k);};
  el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click();}};
 });
 all('.forge-tab').forEach((el,i)=>{
  const k=stats[i];
  active(el,p.stat===k,p.locked||(i===2&&p.fixed));
  put('upgrade-'+(i+1)+'-label',l[k]);
  el.setAttribute('aria-label',l[k]);el.onclick=()=>send(k);
 });
 put('preview-title',l.BEFORE+' → '+l.AFTER);
 put('preview-stat-label',l[p.stat]);
 $('.upgrade-stat use').setAttribute('href',skill?'#f-spark':crit?'#f-target':'#f-sword');
 const suffix=crit?'%':'',n=Math.min(crit?2:5,p.cap-p.current);
 put('preview-current-value',!c?'—':skill?c.skill:p.current+suffix);
 put('preview-next-value',!c?'—':skill?'?':n<=0?t.max:(p.current+1)+(n>1?'–'+(p.current+n):'')+suffix);
 put('chance-label',l.FORGE_CHANCE);put('chance-value',p.chance+'%');
 slot('chance-progress').style.width=p.chance+'%';
 $('.progress-frame').setAttribute('aria-valuenow',p.chance);
 $('.progress-frame').setAttribute('aria-label',l.FORGE_CHANCE);
 put('status-label',skill?l.INFO:n<=0?l.FORGE_CAP:'+'+(n>1?'1–'+n:'1')+suffix+'  ·  '+t.max+' '+p.cap+suffix);
 $('.status').disabled=!skill||p.locked;
 $('.status').onclick=skill?()=>send('info'):null;
 $('.status-icon').textContent=skill?'ⓘ':'↑';
 put('enhance-button-label',p.button);put('enhance-cost','× 1');
 $('.cost svg').setAttribute('class','key-icon '+(p.color==='blue'?'cyan':p.color));
 put('footer-note',l.FORGE_COST);
 $('.enhance-button').disabled=!p.start;
 $('.enhance-button').setAttribute('aria-label',p.button);
 $('[data-action=refresh]').disabled=!p.refresh;
 $('[data-action=back]').disabled=p.locked||!c;
 roster();
}
for(const b of all('.arrow,.side-arrow'))b.onclick=()=>{page+=b.dataset.action.startsWith('previous')?-1:1;roster();};
const info=$('[data-action=back]');
info.textContent='ⓘ';info.onclick=()=>send('info');
$('[data-action=refresh]').onclick=()=>send('refresh');
$('.enhance-button').onclick=e=>{e.currentTarget.disabled=true;send('enhance');};
addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent||typeof e.data!=='string')return;
 const data=JSON.parse(e.data);
 info.setAttribute('aria-label',data.labels.INFO);
 render(data);
});
// Use a single activation for a tap, even if WebKit also generates a click.
let touch;
function control(target){return target.closest('button,[role=button]');}
document.addEventListener('touchstart',e=>{
 const el=control(e.target),point=e.touches[0];
 touch=el&&e.touches.length===1?{el,x:point.clientX,y:point.clientY}:null;
},{passive:true});
document.addEventListener('touchcancel',()=>{touch=null;});
document.addEventListener('touchend',e=>{
 const start=touch,point=e.changedTouches[0];touch=null;
 if(!start||!point||e.touches.length||!e.cancelable)return;
 if(Math.hypot(point.clientX-start.x,point.clientY-start.y)>14||
    !start.el.contains(document.elementFromPoint(point.clientX,point.clientY)))return;
 e.preventDefault();
 if(!start.el.disabled)start.el.click();
},{passive:false});
send('ready');
