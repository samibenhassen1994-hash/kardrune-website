const strings={
 it:['Chat','Scrivi…','Invita nel party','Accetta','Esci dal party','Invito da','Inviato','Nessun giocatore','Sconfitta','Party','Premio già ottenuto'],
 en:['Chat','Message…','Invite to party','Accept','Leave party','Invite from','Sent','No other players','Defeat','Party','Already rewarded'],
 es:['Chat','Mensaje…','Invitar al grupo','Aceptar','Salir del grupo','Invitación de','Enviado','Sin jugadores','Derrota','Grupo','Ya obtenido'],
 de:['Chat','Nachricht…','Einladen','Annehmen','Verlassen','Einladung von','Gesendet','Keine Spieler','Niederlage','Gruppe','Schon erhalten'],
 ja:['チャット','メッセージ…','招待','参加','脱退','招待','送信済み','他のプレイヤーなし','敗北','パーティー','獲得済み'],
 ko:['채팅','메시지…','초대','수락','탈퇴','초대','보냄','다른 플레이어 없음','패배','파티','이미 획득'],
 zh:['聊天','消息…','邀请','接受','离队','邀请来自','已发送','暂无其他玩家','失败','队伍','已领取']
};
export function roomUI(lang,live,keys){
 const [chat,placeholder,invite,accept,leave,from,sent,empty,defeat,party,already]=strings[lang]||strings.en;
 const el=(parent,tag,text='',cls='')=>{
  const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n;
 };
 const button=(parent,text,click)=>{const b=el(parent,'button',text);b.type='button';b.onclick=click;return b;};
 const root=el(document.body,'aside','','social'),stats=el(root,'div','','factor');
 const toast=el(root,'div','','notice'),zone=el(root,'b','⚔ PvP','zone');
 toast.hidden=zone.hidden=true;
 let timer;
 function notify(text){toast.hidden=false;toast.textContent=text;clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,2400);}
 const ui={defeat,stats,zone};
 if(!live)return ui;
 const bar=el(root,'div','','roomBar'),box=el(root,'div','','roomBox'),request=el(root,'div','','request');
 box.hidden=request.hidden=true;
 const log=el(box,'div','','log'),form=el(box,'form'),input=el(form,'input'),submit=el(form,'button','➤');
 input.maxLength=100;input.placeholder=placeholder;input.autocomplete='off';submit.type='submit';
 const members=el(box,'div','','members'),detail=el(box,'div','','detail');
 button(box,'×',()=>{box.hidden=true;input.blur();}).className='dismiss';
 const selfBubble=el(root,'div','','speech self');selfBubble.hidden=true;
 let self,send,players=[],group,selected,expires,last=0;
 function show(mode){
  keys.clear();box.hidden=false;
  log.hidden=form.hidden=mode!==0;members.hidden=mode!==1;detail.hidden=mode!==2;
  if(mode===0){log.scrollTop=log.scrollHeight;input.focus();}
  else input.blur();
 }
 function profile(id){
  const row=players.find(p=>p.id===id);if(!row)return;
  selected=id;show(2);detail.replaceChildren();
  const [hp,max,lv,atk,crit,friendly,inGroup]=row.profile;
  const portrait=ui.portrait?.(row.hero);
  if(portrait){
   const img=el(detail,'img');img.src=portrait;img.alt=row.hero;
   img.style.cssText='float:left;margin-right:8px;width:50px;height:50px;object-fit:cover;object-position:25% center;border-radius:50%;border:1px solid #ffdb86';
  }
  el(detail,'strong',row.name+' · '+row.hero.toUpperCase()+' · LV '+lv);
  el(detail,'p','HP '+hp+'/'+max+' · ATK '+atk+' · CRIT '+crit+'% · ✦ '+(ui.skill?.(row.skill)||row.skill));
  if(!inGroup)button(detail,invite,()=>{send({type:'invite',id});box.hidden=true;notify(sent);});
  else el(detail,'b',(friendly?'✓ ':'')+party);
 }
 function roster(){
  members.replaceChildren();
  if(group)button(members,leave,()=>{send({type:'leave'});box.hidden=true;});
  if(!players.length)el(members,'p',empty);
  for(const p of players)button(members,(p.profile[5]?'✓ ':'')+p.name+' · '+p.hero,()=>profile(p.id));
 }
 button(bar,chat,()=>show(0));button(bar,party,()=>{show(1);roster();});
 input.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){box.hidden=true;input.blur();}};
 form.onsubmit=e=>{
  e.preventDefault();const text=input.value.trim();
  if(!text||performance.now()<last)return;
  last=performance.now()+1050;send({type:'chat',text});input.value='';box.hidden=true;input.blur();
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
  if(group)request.hidden=true;
  if(box.hidden)return;
  if(!detail.hidden&&!players.some(p=>p.id===selected))box.hidden=true;
  if(!members.hidden){
   const key=group+players.map(p=>p.id+p.profile[5]).join();
   if(key!==members.dataset.key){members.dataset.key=key;roster();}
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
   request.hidden=false;request.replaceChildren();
   el(request,'span',from+' '+m.name);
   button(request,accept,()=>{send({type:'accept',id:m.id});request.hidden=true;});
   button(request,'×',()=>request.hidden=true);
   clearTimeout(request.timer);request.timer=setTimeout(()=>request.hidden=true,20000);
  }
  if(m.type==='prize')notify(m.error?'⚠ Shards':m.amount?'+50 Shards':already);
 }});
}
