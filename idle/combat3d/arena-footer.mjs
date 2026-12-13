import {battleLabels} from './battle-labels.mjs';
export function mountArenaFooter(prepare){
 const t=battleLabels(prepare.language),gear=document.createElement('button'),panel=document.createElement('dialog');
 gear.className='battle-gear';gear.setAttribute('aria-label',t.settings);gear.textContent='⚙';
 panel.className='battle-options';panel.setAttribute('aria-label',t.settings);
 panel.innerHTML='<header><strong></strong><button>×</button></header><label></label><div></div><p></p><button class="give-up"></button>';
 panel.querySelector('strong').textContent=t.settings;
 panel.querySelector('label').textContent=t.quality;
 panel.querySelector('p').textContent=t.help;
 const close=panel.querySelector('header button'),giveUp=panel.querySelector('.give-up');
 close.setAttribute('aria-label',t.close);close.onclick=()=>panel.close();
 giveUp.disabled=true;giveUp.textContent=t.surrender;
 giveUp.onclick=()=>{panel.close();parent.postMessage({type:'arena_surrender',matchId:prepare.matchId,round:prepare.round},location.origin);};
 gear.onclick=()=>panel.showModal();
 panel.onclick=e=>{if(e.target===panel){const b=panel.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)panel.close();}};
 document.body.append(gear,panel);
 const receive=e=>{
  const d=e.data;
  if(e.source!==parent||e.origin!==location.origin||d?.type!=='arena_ui'||d.matchId!==prepare.matchId||d.round!==prepare.round)return;
  if(d.finished){panel.close();gear.hidden=true;giveUp.disabled=true;return;}
  giveUp.disabled=!d.enabled;
 };
 window.addEventListener('message',receive);
 parent.postMessage({type:'arena_ui_ready',matchId:prepare.matchId,round:prepare.round},location.origin);
 return {dispose(){window.removeEventListener('message',receive);gear.remove();panel.remove();}};
}
export function attachOptions(stage,audio,t){
 const panel=document.querySelector('.battle-options'),select=stage.querySelector('select[aria-label="Graphics quality"]');
 if(!panel)return;
 if(select){
  select.removeAttribute('style');select.setAttribute('aria-label',t.quality);
  Array.from(select.options).forEach((o,i)=>o.textContent=[t.auto,t.ultra,t.low,t.medium,t.high][i]);
  panel.querySelector('label').append(select);
 }
 panel.querySelector('div').append(audio);
}
