import {clear} from '../../idle_flutter/web/combat3d/territory-session.mjs';

const earliestRemainingMs=9*60000,latestRemainingMs=4*60000;
const openingMs=6000,reward=200;
export const contestPoint={x:0,z:0};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function spawnContest(world,now,random=Math.random){
 if(world.contest||!Number.isFinite(world.deadline))return world.contest;
 const last=world.deadline-latestRemainingMs;
 if(now>last)return;
 // undefined: not rolled yet; null: this room will not have the event.
 if(world.contestAt===undefined){
  const first=world.deadline-earliestRemainingMs;
  world.contestAt=random()<.5?first+Math.floor(random()*(last-first+1)):null;
 }
 if(world.contestAt===null||now<world.contestAt)return;
 const c=world.contest={state:'available',x:0,z:0,openedAt:0};
 for(const m of world.mobs){
  if(!m.home||!m.hp||m.type===4||distance(m.home,c)>9)continue;
  const n=Math.hypot(m.home.x,m.home.z)||1;
  m.contestPost={x:3.1*m.home.x/n,z:3.1*m.home.z/n};
 }
 return c;
}
export function beginContest(c,s,now){
 const g=s.game,p=g.players[0];
 if(c?.state!=='available'||!s.ready||g.state!=='running'||g.opening||!p.hp||p.action
   ||distance(p,c)>2.15||!clear(g,p,c,0,c))return false;
 c.state='opening';c.opener=s.id;c.openedAt=now;
 c.origin={x:p.x,z:p.z,hp:p.hp};
 return true;
}
export function tickContest(world,active,now){
 const c=world.contest;if(c?.state!=='opening')return;
 const s=active.find(a=>a.id===c.opener),g=s?.game,p=g?.players[0];
 if(g?.state!=='running'||!p.hp||p.hp<c.origin.hp||p.action||distance(p,c.origin)>.18||distance(p,c)>2.15){
  c.state='available';c.opener=null;c.openedAt=0;return;
 }
 if(now-c.openedAt<openingMs)return;
 c.state='claimed';c.winner=s.id;c.opener=null;c.openedAt=0;
 for(const m of world.mobs)if(m.contestPost)delete m.contestPost;
 g.contestShards=reward;
 g.emit('contestLoot',0,0,{shards:reward,key:'red'});
}
export function contestFrame(world,now=0){
 const c=world?.contest;
 return c?[c.state==='claimed'?2:c.state==='opening'?1:0,c.opener??null,c.state==='opening'?Math.max(0,now-c.openedAt):0,c.winner??null]:null;
}
