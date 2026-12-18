import {clear} from '../../idle_flutter/web/combat3d/territory-session.mjs';
import {radius} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {emptyLoot} from '../../idle_flutter/web/combat3d/territory-session.mjs';
export const active=s=>s?.ready&&!s.paying&&s.game.state==='running'&&s.game.players[0].hp>0;
const send=(s,data)=>{if(s.bot)return;try{s.ws.send(JSON.stringify(data));}catch{}};
export function social(room,s,msg,now){
 if(!active(s))return;
 const all=[...room.explorers.values()].filter(active);
 if(msg.type==='chat'){
  if(typeof msg.text!=='string'||now<(s.nextChat||0))return;
  const text=msg.text.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,100);
  if(!text)return;
  s.nextChat=now+1000;
  const row={id:s.id,name:s.name,text};
  const log=room.chat??=[];log.push(row);if(log.length>30)log.shift();
  if(!s.bot)room.greeting?.(text,now);
  for(const a of all)send(a,{type:'chat',row});
  return;
 }
 if(msg.type==='leave'){
  const rest=all.filter(b=>b!==s&&b.group&&b.group===s.group);
  if(rest.length===1)rest[0].group=null;
  s.group=null;s.invite=null;return;}
 const other=all.find(p=>p.id===msg.id&&p!==s);
 if(!other)return;
 if(msg.type==='invite'&&!other.group&&now>=(s.nextInvite||0)){
  s.nextInvite=now+3000;
  other.invite={from:s.id,until:now+20000};
  send(other,{type:'invite',id:s.id,name:s.name});
 }
 if(msg.type==='accept'&&!s.group&&s.invite?.from===other.id&&s.invite.until>now){
  s.group=other.group??=crypto.randomUUID();s.invite=null;
 }
}
export function duelStep(s,all){
 const g=s.game,p=g.players[0];
 if(!p.hp){s.wantsAttack=false;g.step();return;}
 let best=null,dist=Infinity;
 if(p.x*p.x+p.z*p.z<=100){
  const locked=p.action?.peer;
  const opener=s.contest?.opener;
  const preferred=s.bot&&!locked&&opener&&opener!==s.id?all.find(b=>b.id===opener&&active(b)
   &&!(s.group&&b.group===s.group)&&Math.hypot(p.x-b.game.players[0].x,p.z-b.game.players[0].z)<=radius
   &&clear(g,p,b.game.players[0],.36)):null;
  for(const b of all){
   if(b===s||preferred&&b!==preferred||!active(b)||s.group&&s.group===b.group||locked&&b.id!==locked)continue;
   const q=b.game.players[0],d=(p.x-q.x)**2+(p.z-q.z)**2;
   if(d>=dist||q.x*q.x+q.z*q.z>100||d>radius**2)continue;
   g.players.push(q);
   if(g.reachable(g.players.length-1)){best=b;dist=d;}
   g.players.pop();
  }
 }
 if(p.dots.length)p.dots=p.dots.filter(d=>!d.duelist||all.some(b=>b.id===d.duelist&&active(b)&&!(s.group&&s.group===b.group)&&p.x*p.x+p.z*p.z<=100&&Math.hypot(b.game.players[0].x,b.game.players[0].z)<=10));
 const q=best?.game.players[0],index=g.players.length;
 if(best){g.rival=best.id;g.players.push(q);}
 const first=g.events.length,auto=g.autoAttack;
 // A hero holding the lock cannot interrupt their own opening with auto attack.
 if(s.contest?.opener===s.id)g.autoAttack=false;
 try{
  if(g.wantsSkill)g.useSkill();
  if(s.wantsAttack){s.wantsAttack=false;g.manualAttack();}
  g.step();
 }finally{g.autoAttack=auto;if(best){g.players.pop();g.rival=null;}}
 if(best){
  for(let i=first;i<g.events.length;i++){
   const e=g.events[i];
   if(e.type==='damage'&&e.target===index){
    best.game.emit('damage',index,0,{amount:e.amount,critical:e.critical,peer:s.id});
   }
  }
  if(!q.hp){
   best.killer=s;g.duels++;best.game.state='finished';best.game.loot=emptyLoot();
  }
 }
 if(!p.hp&&g.defeatedBy){
  s.killer=all.find(b=>b.id===g.defeatedBy);
  if(s.killer)s.killer.game.duels++;
 }
}
