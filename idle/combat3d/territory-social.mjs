import {adventureLanguage} from './adventure-language.mjs?v=22';
const strings={
 it:['Chat','Scrivi…','Invita nel gruppo','Accetta','Esci dal gruppo','Invito da','Inviato','Nessun giocatore','Sconfitta','Gruppo','Premio già ottenuto'],
 en:['Chat','Message…','Invite to party','Accept','Leave party','Invite from','Sent','No other players','Defeat','Party','Already rewarded'],
 es:['Chat','Mensaje…','Invitar al grupo','Aceptar','Salir del grupo','Invitación de','Enviado','Sin jugadores','Derrota','Grupo','Ya obtenido'],
 de:['Chat','Nachricht…','Einladen','Annehmen','Verlassen','Einladung von','Gesendet','Keine Spieler','Niederlage','Gruppe','Schon erhalten'],
 ja:['チャット','メッセージ…','招待','参加','脱退','招待','送信済み','他のプレイヤーなし','敗北','パーティー','獲得済み'],
 ko:['채팅','메시지…','초대','수락','탈퇴','초대','보냄','다른 플레이어 없음','패배','파티','이미 획득'],
 zh:['聊天','消息…','邀请','接受','离队','邀请来自','已发送','暂无其他玩家','失败','队伍','已领取']
};
export function roomUI(lang,live,resetMovement){
 const t=adventureLanguage(lang);
 const [chat,placeholder,invite,accept,leave,from,sent,empty,defeat,party]=strings[lang]||strings.en;
 const pendingSuffix=({it:'da estrarre',es:'por extraer',de:'zu extrahieren',ja:'未持ち帰り',ko:'탈출 필요',zh:'待撤离'})[lang]||'to extract';
 const [notCredited,creditError]=({
  it:['Duello: nessun accredito','Duello: verifica il saldo'],
  en:['Duel: no reward credited','Duel: check your balance'],
  es:['Duelo: sin abono','Duelo: revisa tu saldo'],
  de:['Duell: keine Gutschrift','Duell: Guthaben prüfen'],
  ja:['決闘：報酬なし','決闘：残高を確認'],
  ko:['결투: 보상 없음','결투: 잔액 확인'],
  zh:['对决：未获得奖励','对决：请检查余额']
 })[lang]||['Duel: no reward credited','Duel: check your balance'];
 const el=(parent,tag,text='',cls='')=>{
  const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n;
 };
 const button=(parent,text,click)=>{const b=el(parent,'button',text);b.type='button';if(text==='×')b.setAttribute('aria-label',t.close);b.onclick=click;return b;};
 const root=el(document.body,'aside','','social');
 const toast=el(root,'div','','notice'),zone=el(root,'b','⚔ PvP','zone');
 toast.hidden=zone.hidden=true;
 toast.setAttribute('role','status');
 let timer;
 function notify(text,ms=2400){toast.hidden=false;toast.textContent=text;clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,ms);}
 const [settings,exit]=({it:['Impostazioni','Esci dall’avventura'],es:['Ajustes','Salir de la aventura'],de:['Einstellungen','Abenteuer verlassen'],ja:['設定','冒険を終了'],ko:['설정','모험 나가기'],zh:['设置','退出冒险']})[lang]||['Settings','Leave adventure'];
 const gear=button(document.body,'⚙',()=>toggle('settings'));gear.id='gear';gear.setAttribute('aria-label',settings);
 const box=el(root,'div','','roomBox'),request=el(root,'div','','request');
 const prefs=el(box,'div','','prefs'),stats=el(prefs,'div','','factor');
 const debugLabel=({it:'Debug prestazioni',es:'Depurar rendimiento',de:'Leistungsdiagnose',
  ja:'パフォーマンス診断',ko:'성능 진단',zh:'性能调试'})[lang]||'Performance debug';
 const network=document.getElementById('network'),debugKey='kardrune.adventure.diagnostics';
 const debug=button(prefs,debugLabel,()=>setDebug(network.hidden,true));
 debug.setAttribute('aria-controls','network');
 function setDebug(enabled,save=false){
  network.hidden=!enabled;
  debug.setAttribute('aria-pressed',String(enabled));
  if(save)try{localStorage.setItem(debugKey,enabled?'1':'0');}catch{}
 }
 let savedDebug;
 try{savedDebug=localStorage.getItem(debugKey);}catch{}
 setDebug(new URLSearchParams(location.search).get('diagnostics')==='1'||savedDebug==='1');
 let leaving=false;
 function quit(){
  if(leaving)return;
  leaving=true;
  window.parent.postMessage('territory-exit',location.origin);
  ui.disconnect?.();
 }
 function exitButton(parent){
  const b=button(parent,exit,quit);
  b.className='leaveAdventure';
  // WebKit can suppress the synthesized click while the live HUD is updating.
  b.addEventListener('touchend',e=>{
   if(e.touches.length)return;
   const point=e.changedTouches[0];
   if(!point||!b.contains(document.elementFromPoint(point.clientX,point.clientY)))return;
   e.preventDefault();quit();
  },{passive:false});
  return b;
 }
 exitButton(prefs);
 exitButton(document.body).id='exitRun';
 const bag=document.getElementById('bag'),inventory=document.getElementById('loot');
 let mode='',partyButton,input,log,members,detail;
 box.hidden=request.hidden=true;
 function close(){
  mode='';box.hidden=request.hidden=inventory.hidden=true;
  if(document.activeElement===input)input.blur();
  for(const node of [gear,bag,partyButton])node?.setAttribute('aria-expanded','false');
 }
 function show(next){
  if(next==='chat'){request.hidden=inventory.hidden=true;bag.setAttribute('aria-expanded','false');}
  else close();
  resetMovement();mode=next;box.hidden=false;
  box.dataset.view=next;
  prefs.hidden=next!=='settings';
  gear.setAttribute('aria-expanded',String(!prefs.hidden));
  if(!live)return;
  log.hidden=next!=='chat';members.hidden=next!=='party';detail.hidden=next!=='profile';
  partyButton.setAttribute('aria-expanded',String(!members.hidden||!detail.hidden));
  if(!log.hidden)log.scrollTop=log.scrollHeight;
 }
 function toggle(next){
  if(mode===next||(next==='party'&&mode==='profile')){close();return;}
  show(next);
  if(next==='party')roster();
 }
 button(box,'×',close).className='dismiss';
 document.addEventListener('pointerdown',e=>{
  if(e.target.closest('#gear,#party,#loot,.roomBox,.request,.chatLine'))return;
  if(e.target.closest('#bag')&&mode==='')return;
  close();
 },true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 const ui={defeat,stats,zone,levelLabel:t.level};
 if(!live)return ui;
 const form=el(root,'form','','chatLine');
 log=el(box,'div','','log');input=el(form,'input');
 const submit=el(form,'button','➤');
 input.maxLength=100;input.placeholder=placeholder;input.autocomplete='off';input.enterKeyHint='send';
 input.setAttribute('aria-label',chat);submit.type='submit';submit.setAttribute('aria-label',chat);
 input.onfocus=()=>{if(mode!=='chat')show('chat');};
 members=el(box,'div','','members');detail=el(box,'div','','detail');
 const selfBubble=el(root,'div','','speech self');selfBubble.hidden=true;
 let self,send,players=[],group,selected,expires,last=0;
 partyButton=button(root,'',()=>toggle('party'));partyButton.id='party';
 partyButton.setAttribute('aria-label',party);
 partyButton.innerHTML='<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1H2zm14-15a3 3 0 0 1 0 6m2 3q4 1 4 6h-3"/></svg>';
 function profile(id){
  const row=players.find(p=>p.id===id);if(!row)return;
  selected=id;show('profile');detail.replaceChildren();
  const [hp,max,lv,atk,crit,friendly,inGroup]=row.profile;
  const portrait=ui.portrait?.(row.hero);
  if(portrait){
   const img=el(detail,'img');img.src=portrait;img.alt=row.hero;
   img.style.cssText='float:left;margin-right:8px;width:50px;height:50px;object-fit:cover;object-position:25% center;border-radius:50%;border:1px solid #ffdb86';
  }
  el(detail,'strong',row.name+' · '+t.hero(row.hero).toUpperCase()+' · '+t.level+' '+lv);
  el(detail,'p',t.hp+' '+hp+'/'+max+' · '+t.atk+' '+atk+' · '+t.crit+' '+crit+'% · ✦ '+(ui.skill?.(row.skill)||row.skill));
  if(!inGroup)button(detail,invite,()=>{send({type:'invite',id});close();notify(sent);});
  else el(detail,'b',(friendly?'✓ ':'')+party);
 }
 const rosterKey=()=>String(group)+players.map(p=>p.id+':'+p.profile[2]+':'+p.profile[5]+p.profile[6]).join();
 function roster(){
  members.dataset.key=rosterKey();
  members.replaceChildren();
  if(group)button(members,leave,()=>{send({type:'leave'});close();});
  if(!players.length)el(members,'p',empty);
  for(const p of players)button(members,(p.profile[5]?'✓ ':'')+p.name+' · '+t.level+' '+p.profile[2]+' · '+t.hero(p.hero),()=>profile(p.id));
 }
 input.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){close();}};
 form.onsubmit=e=>{
  e.preventDefault();const text=input.value.trim();
  if(!text||!send||performance.now()<last)return;
  last=performance.now()+1050;send({type:'chat',text});input.value='';close();
 };
 function add(row){
  el(log,'div',row.name+' · '+row.text);
  if(log.childElementCount>30)log.firstChild.remove();
  log.scrollTop=log.scrollHeight;
 }
 return Object.assign(ui,{profile,selfBubble,bind(fn){send=fn;},
 update(rows,combat,inParty){
  players=rows.map(([id,hero,name])=>({id,hero,name,...combat.find(c=>c.id===id)})).filter(p=>p.profile);
  group=inParty;
  if(group&&!request.hidden)close();
  if(box.hidden)return;
  if(!detail.hidden&&!players.some(p=>p.id===selected))close();
  if(!members.hidden){
   const key=rosterKey();
   if(key!==members.dataset.key)roster();
  }
 },
 receive(m,others){
  if(m.type==='room'){self=m.self;m.log.forEach(add);}
  if(m.type==='chat'){
   add(m.row);
   if(m.row.id===self){
    selfBubble.textContent=m.row.text;selfBubble.hidden=false;
    clearTimeout(expires);expires=setTimeout(()=>selfBubble.hidden=true,4000);
   }else others.speak(m.row);
  }
  if(m.type==='invite'){
   close();mode='invite';request.hidden=false;request.replaceChildren();
   el(request,'span',from+' '+m.name);
   button(request,accept,()=>{send({type:'accept',id:m.id});close();});
   button(request,'×',close);
   clearTimeout(request.timer);request.timer=setTimeout(()=>{if(mode==='invite')close();},20000);
  }
  if(m.type==='prize'){
   const paid=Number.isSafeInteger(m.amount)&&m.amount>0;
   notify(m.error?'⚠ '+creditError:paid?(Number.isSafeInteger(m.pendingDuel)?'+'+m.amount+' '+t.shards+' · '+pendingSuffix:'✓ +'+m.amount+' '+t.shards):notCredited,paid?4500:3200);
  }
 }});
}
