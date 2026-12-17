import {combatSpeed,initSession,sessionTick,exitPoint,emptyLoot} from './territory-session.mjs?v=20';
import {RealtimeDuel} from './realtime-engine.mjs';
import {createOrc,orcType,provokeOrc} from './territory-orc.mjs?v=2';
import {LEVEL} from './adventure-engine.mjs';

export const sessionSeconds=600;
export const radius=1.95;
export class Territory extends RealtimeDuel {
 constructor(map,card,{live=false}={}){
  const goblin={hero:'goblin',skill:'C1',hp:LEVEL.hp,attack:LEVEL.attack,crit:LEVEL.crit};
  super([{...card,skill:card.skillId},goblin],{officialTeam:true,cpu:false,autoInterval:1.55,autoDamage:1,initialCharge:0,seed:Math.floor(Math.random()*4294967296)});
  const [hero,enemy]=this.players;
  this.players=[hero,...map.enemySpawnCandidates.map(()=>structuredClone(enemy))];
  [map.playerSpawn,...map.enemySpawnCandidates].forEach(({position:[x,,z]},i)=>Object.assign(this.players[i],{x,z}));
  this.boxes=map.collisionBoxes.map(({center:[x,,z],size:[w,,h]})=>[x-w/2,x+w/2,z-h/2,z+h/2]);
  this.config.duration=Infinity;
  this.state='running';
  this.exitTicks=0;
  this.autoAttack=true;
  this.remaining=sessionSeconds;
  this.liveBalance=live&&map.version===2;
  if(map.version===2){
   initSession(this,map);
   if(card.orcBoss)this.players.push(createOrc(enemy,this.liveBalance));
  }
 }
 free(x,z){return !this.boxes.some(([l,r,b,t])=>(x-Math.max(l,Math.min(x,r)))**2+(z-Math.max(b,Math.min(z,t)))**2<.31**2);}
 move(x,z,dt){
  const p=this.players[0],scale=dt*combatSpeed/Math.max(1,Math.hypot(x,z));
  if(!p.hp)return;
  if(x||z){this.exitTicks=0;this.movingInput=true;}
  if(this.free(p.x+x*scale,p.z))p.x+=x*scale;
  if(this.free(p.x,p.z+z*scale))p.z+=z*scale;
 }
 reachable(i){
  const p=this.players[0],q=this.players[i];
  if(!i||!q?.hp||!p.hp)return false;
  const dx=q.x-p.x,dz=q.z-p.z;
  if(dx*dx+dz*dz>radius*radius)return false;
  return !this.boxes.some(([l,r,b,t])=>{
   const a=(l-p.x)/(dx||1e-9),c=(r-p.x)/(dx||1e-9),d=(b-p.z)/(dz||1e-9),e=(t-p.z)/(dz||1e-9);
   return Math.max(0,Math.min(a,c),Math.min(d,e))<=Math.min(1,Math.max(a,c),Math.max(d,e));
  });
 }
 target(i){
  if(i)return 0;
  if(this.rival)return this.players.length-1;
  let best=Infinity,index=0;
  const p=this.players[0];
  this.players.forEach((q,j)=>{
   const d=(q.x-p.x)**2+(q.z-p.z)**2;
   if(d<best&&this.reachable(j)){best=d;index=j;}
  });
  return index;
 }
 range(){return radius;}
 canCast(p){return this.chests?!p.silence:super.canCast(p);}
 begin(i,kind){
  const p=this.players[i];
  if(this.chests&&!i&&kind==='skill'&&!p.freeze){
   if(p.skill==='C3'&&p.used.armed){p.maxHp-=15;p.hp=Math.min(p.hp,p.maxHp);}
   p.used={};p.shield=({C2:1,R3:1,E2:2,U4:2})[p.skill]||0;
  }
  super.begin(i,kind);
  // Only live normal mobs set this field. The action/impact windows are unchanged.
  if(i&&kind==='auto'&&p.attackInterval)p.nextAuto=this.time+p.attackInterval;
  if(!i&&this.rival&&p.action)p.action.peer=this.rival;
 }
 setAutoAttack(enabled){if(typeof enabled==='boolean')this.autoAttack=enabled;}
 manualAttack(){
  const p=this.players[0],target=this.target(0);
  if(this.state!=='running'||!p.hp||!target||!this.reachable(target)||p.action||p.queued
   ||this.opening||p.nextAuto>this.time||p.guardUntil>this.time||p.dodgeUntil>this.time)return false;
  this.begin(0,'auto');
  return true;
 }
 useSkill(){
  if(!this.target(0)||!this.canQueue(0,'skill'))return;
  this.request(0,'skill');
 }
 advance(dt){
  this.elapsed=(this.elapsed||0)+dt;
  super.advance(this.elapsed-this.time);
 }
 emit(type,i,j,detail={}){
  if(this.rival&&(i===this.players.length-1||j===this.players.length-1))detail={...detail,peer:this.rival};
  return super.emit(type,i,j,detail);
 }
 damage(i,j,raw,detail={}){
  const n=super.damage(i,j,raw,detail);
  if(!j&&n&&!this.players[0].hp){
   if(detail.dot)this.defeatedBy=this.dotSources?.shift();
   else if(detail.counter&&this.rival&&i===this.players.length-1)this.defeatedBy=this.rival;
  }else if(!j&&detail.dot)this.dotSources?.shift();
  if(this.rival&&j===this.players.length-1)return n;
  if(n>0&&!i&&j&&!detail.dot)provokeOrc(this,this.players[j]);
  if(this.partyId&&n>0&&!i&&j&&!detail.dot){
   (this.players[j].contributors??=new Set()).add(this.partyId);
  }
  return n;
 }
 step(){
  this.time=++this.tick/60;
  if(this.chests)sessionTick(this);
  for(const [i,p] of this.players.entries()){
   if(this.rival&&i===this.players.length-1)break;
   if(!p.hp||p.type===orcType||i&&this.chests&&(p.state!=='hunt'||this.partyId&&p.focus!==this.partyId))continue;
   const a=p.action;
   if(a&&!a.done&&this.time>=a.impactAt){
    a.done=true;
    if((!a.peer||a.peer===this.rival)&&this.reachable(i||a.target)){
     const q=this.players[a.target],dots=q.dots.length;
     if(!i&&p.dots.length)this.dotSources=p.dots.map(d=>d.duelist);
     this.hit(i,a);
     this.dotSources=null;
     if(a.peer)for(const d of q.dots.slice(dots))d.duelist=this.partyId;
    }
   }
   if(a&&this.time>=a.endAt)p.action=null;
   if(!this.reachable(i||this.target(i))){p.queued=null;continue;}
   if(p.action)continue;
   if(p.queued&&this.available(i,'skill')){p.queued=null;this.input(i,'skill');}
   else if((i||this.autoAttack)&&this.time>=p.nextAuto&&this.players[this.target(i)]?.state!=='neutral'){
    this.begin(i,'auto');
    if(i&&!this.chests)p.nextAuto=this.time+3;
   }
  }
  const hero=this.players[0];
  if(!hero.hp){this.state='finished';this.loot=emptyLoot();}
  else if(this.chests){
   if(!this.partyId)this.remaining=Math.min(this.remaining,sessionSeconds-this.time);
   if(this.remaining<=0){this.state='expired';this.loot=emptyLoot();return;}
   if(!this.movingInput&&Math.hypot(hero.x-exitPoint.x,hero.z-exitPoint.z)<=exitPoint.radius){
    if(++this.exitTicks>=181)this.state='extracted';
   }else this.exitTicks=0;
   this.movingInput=false;
  }
 }
}
