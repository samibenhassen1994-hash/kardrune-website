import registry from '../../idle_flutter/web/combat3d/skill-registry.json' with {type:'json'};
import profiles from '../../idle_flutter/web/combat3d/approved-skill-profiles.json' with {type:'json'};
import motions from '../../idle_flutter/web/combat3d/motion-catalog.json' with {type:'json'};
const basicDuration=2/1.75;
function cardTiming(card){
 const skill=registry.skills.find(row=>row.id===card.skillId);
 const config={...skill.presentation,...profiles.skills[card.skillId],...profiles.characters[card.hero]?.[card.skillId]};
 const motion=motions.clips.find(row=>row.id===config.motionId);
 return {attack:{duration:basicDuration,impact:basicDuration*.45},skill:{duration:Math.max(config.duration,(motion?.duration??0)/config.rate),impact:config.impact}};
}
import {TeamBattle} from '../../idle_flutter/web/combat3d/team-engine.mjs';
import {RealtimeDuel} from '../../idle_flutter/web/combat3d/realtime-engine.mjs';
import {CARD_STAT_LIMITS} from '../../shared/card_stat_limits.js';
import {OLYMPUS_HEROES,validSkillForCard} from '../../shared/skill_catalog.js';
const HEROES=new Set(['sam','lira','rhea','dren','tor','aria','kael','neris','nyra',...Object.keys(OLYMPUS_HEROES)]);
export const ONLINE_PROTOCOL=2;
const secureRandom=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
// Instantiate only from the lobby's verified grants, never a client payload.
export class OnlineDuel {
 constructor({matchId,round,cards,now,starter=0,blessings=[],random=secureRandom,timings=null,team=false}){
  if(!matchId||!Number.isInteger(round)||round<1||round>3||!Number.isFinite(now)||cards?.length!==(team?6:2))throw Error('Invalid round');
  for(const c of cards){const cap=CARD_STAT_LIMITS[c.stage];if(!cap||!HEROES.has(c.hero)||c.id!==`${c.hero}:${c.stage}`||!validSkillForCard(c.id,c.skillId,c.stage)||!Number.isInteger(c.attack)||c.attack<1||c.attack>cap.attack[1]||!Number.isInteger(c.crit)||c.crit<0||c.crit>cap.crit[1])throw Error('Invalid verified card');}
  this.team=team;this.matchId=matchId;this.round=round;this.cards=structuredClone(cards);this.startedAt=now;this.lastNow=now;
  this.sequences=[0,0];this.buckets=[{at:now,n:0},{at:now,n:0}];this.events=[];
  this.engine=new (team?TeamBattle:RealtimeDuel)(cards.map(c=>({hero:c.hero,skill:c.skillId,hp:[0,240,340,430][c.stage],attack:c.attack,crit:c.crit})),{cpu:false,duration:team?120:60,...(team?{officialTeam:true,starter,autoDamage:1,autoInterval:4,initialCharge:2}:{})},timings??cards.map(cardTiming));
  this.engine.random=random;
  this.roundLog=[];this.contributions=cards.map(()=>({damage:0,received:0,healing:0,absorbed:0,criticals:0,skills:0,kills:0}));this.lastHit={};
  // The D20 winner opens. Both sides retain defensive control from the first tick.
  const begin=this.engine.begin.bind(this.engine);
  this.starter=starter;this.openerImpact=null;
  this.engine.begin=(side,kind)=>{
   if(!team && side!==starter && (this.openerImpact===null || this.engine.time<this.openerImpact))return;
   begin(side,kind);
   if(side===starter && this.openerImpact===null && this.engine.players[side].action)
    this.openerImpact=this.engine.players[side].action.impactAt;
  };
  const available=this.engine.available.bind(this.engine);
  this.engine.available=(side,kind)=>available(side,kind)&&
   (team || side===starter || !['attack','skill'].includes(kind) || (this.openerImpact!==null && this.engine.time>=this.openerImpact));
  this.blessings=blessings.map(b=>b&&Object.values(OLYMPUS_HEROES).some(d=>d.skillId===b.skillId&&d.blessing.type===b.type&&d.blessing.value===b.value)?{...b}:null);
  for(let i=0;i<2;i++){const p=this.engine.players[i],b=this.blessings[i];if(b?.type==='attack_pct')p.attack+=Math.floor(p.attack*b.value/100);if(b?.type==='crit_pct')p.crit=Math.min(25,p.crit+b.value);}
  this.spent=new Set();
  const damage=this.engine.damage.bind(this.engine),spent=this.spent;
  this.engine.damage=(i,j,raw,detail={})=>{
   const direct=!detail.dot&&!detail.counter&&!detail.extra,b=this.blessings[j];
   if(direct&&b?.type==='shield_first'&&!spent.has(j)){spent.add(j);raw-=Math.floor(raw*b.value/100);this.engine.emit('blessing',j,j,{skillId:b.skillId,type:b.type});}
   const actual=damage(i,j,raw,detail),a=this.blessings[i];
   if(direct&&actual>0){if(a?.type==='lifesteal_pct')this.engine.heal(i,actual*a.value/100);
    if(b?.type==='heal_after_hit'&&!spent.has(j)){spent.add(j);this.engine.heal(j,b.value);}}
   return actual;
  };
  this.engine.start();this.collect();
 }
 checkpoint(){
  const {tick,time,serial,state,winner,players,nextAutoBeat}=this.engine;
  return {team:this.team,matchId:this.matchId,round:this.round,cards:this.cards,starter:this.starter,blessings:this.blessings,
   now:this.startedAt,lastNow:this.lastNow,sequences:this.sequences,buckets:this.buckets,
   contributions:this.contributions,lastHit:this.lastHit,openerImpact:this.openerImpact,spent:[...this.spent],roundLog:this.roundLog,
   engine:{tick,time,serial,state,winner,players,nextAutoBeat}};
 }
 static restore(saved){
  const duel=new OnlineDuel(saved);
  Object.assign(duel.engine,saved.engine);
  duel.engine.events=[];duel.events=[];
  duel.lastNow=saved.lastNow;duel.sequences=saved.sequences;duel.buckets=saved.buckets;
  duel.contributions=saved.contributions??duel.contributions;duel.lastHit=saved.lastHit??{};duel.openerImpact=saved.openerImpact;duel.roundLog=saved.roundLog;
  for(const side of saved.spent)duel.spent.add(side);
  return duel;
 }
 collect(){const batch=this.engine.drain();this.events.push(...batch);
  for(const e of batch){
   const a=this.contributions[e.actor],t=this.contributions[e.target];
   if(e.type==='damage'&&a&&t){a.damage+=e.amount;t.received+=e.amount;if(e.critical&&e.amount>0)a.criticals++;if(e.amount>0)this.lastHit[e.target]=e.actor;}
   if(e.type==='heal'&&a)a.healing+=e.amount;
   if(e.type==='block'&&a)a.absorbed+=Math.max(0,e.amount??0);
   if(e.type==='skill'&&a)a.skills++;
   if(e.type==='death'&&this.lastHit[e.actor]!=null)this.contributions[this.lastHit[e.actor]].kills++;

   if(e.type==='damage')this.roundLog.push({kind:e.dot?'dot':e.counter?'counter':e.extra?'extra_hit':'hit',actor:e.actor,target:e.target,damage:e.amount,critical:e.critical===true});
   if(e.type==='heal'||e.type==='skill')this.roundLog.push({kind:e.type,actor:e.actor,target:e.target,heal:e.amount,skillId:e.skillId});
  }if(this.events.length>512)this.events.splice(0,this.events.length-512);}
 advance(now){if(!Number.isFinite(now)||now<this.lastNow)return;this.lastNow=now;const target=Math.min(this.engine.config.duration,(now-this.startedAt)/1000);this.engine.advance(Math.max(0,target-this.engine.time));this.collect();}
 input(side,message,now){
  if(side!==0&&side!==1)return false;
  const bucket=this.buckets[side];if(now-bucket.at>=1000){bucket.at=now;bucket.n=0;}if(++bucket.n>12)return false;
  if(!message||Object.keys(message).some(k=>!['type','matchId','round','seq','action','actor','target'].includes(k))||message.matchId!==this.matchId||message.round!==this.round||!Number.isSafeInteger(message.seq)||message.seq<=this.sequences[side]||!['attack','skill','guard','dodge',...(this.team?['target']:[])].includes(message.action))return false;
  const targeting=this.team&&message.action==='target';
  if(targeting){
   if(!Number.isInteger(message.target)||message.target<0||message.target>=6||Math.floor(message.target/3)===side)return false;
  }else if(message.target!==undefined||this.team&&message.action!=='skill')return false;
  const actor=this.team?message.actor:side;
  if(this.team&&(!Number.isInteger(actor)||actor<side*3||actor>=side*3+3))return false;
  this.sequences[side]=message.seq;this.advance(now);
  if(targeting){
   const p=this.engine.players[actor];
   if(this.engine.state!=='running'||p.hp<=0||this.engine.players[message.target].hp<=0)return false;
   p.focus=message.target;
   return true;
  }
  const accepted=this.engine.request(actor,message.action);this.collect();return accepted;
 }
 botAction(side,points,now){
  this.advance(now);if(this.engine.state!=='running')return;
  const level=points>=1500?5:points>=900?4:points>=500?3:points>=250?2:points>=100?1:0;
  const actor=this.team?side*3+Math.floor(this.engine.random()*3):side;
  const p=this.engine.players[actor],q=this.engine.players[this.team?this.engine.target(actor):1-side],time=this.engine.time;
  if(time<(p.botReactAt??0))return;
  p.botReactAt=time+[1.5,1.3,1.1,.9,.75,.6][level]*(.8+this.engine.random()*.4);
  if(this.engine.random()<[.55,.45,.35,.25,.18,.12][level])return;
  // Only react to already broadcast attack windup, never its pre-rolled crit/result.
  const threat=q.action&&!q.action.done&&q.action.impactAt-time<=.25;
  if(this.team&&(['N4','D6'].includes(p.skill)&&p.hp>p.maxHp*.75||['D2','D4'].includes(p.skill)&&!this.engine.players.some((enemy,index)=>Math.floor(index/3)!==side&&enemy.action?.target===actor&&!enemy.action.done)))return;
  const actions=this.team?['skill']:threat?['dodge','guard','skill','attack']:['skill','attack'];
  for(const action of actions)if(this.input(side,{matchId:this.matchId,round:this.round,seq:this.sequences[side]+1,action,...(this.team?{actor}:{})},now))break;
 }
 summary(){
  const players=this.contributions.map((s,i)=>({...s,hero:this.cards[i].hero,skillId:this.cards[i].skillId,cardId:this.cards[i].id,hp:this.engine.players[i].hp,maxHp:this.engine.players[i].maxHp,team:Math.floor(i/3),score:s.damage+s.healing+s.absorbed+s.skills*10+s.kills*25}));
  const mvp=players.reduce((best,p,i)=>p.score>players[best].score?i:best,0);
  return {players,mvp};
 }
 snapshot(side,after=0){return {type:'combat_state',team:this.team,protocol:ONLINE_PROTOCOL,matchId:this.matchId,round:this.round,selfIndex:side,
  ...(this.engine.state==='finished'?{summary:this.summary()}:{}),serverTime:this.lastNow,startedAt:this.startedAt,time:this.engine.time,duration:this.engine.config.duration,state:this.engine.state,winner:this.engine.winner,ack:this.sequences[side],cards:this.cards,
  players:this.engine.players.map((p,i)=>({hero:p.hero,skill:p.skill,hp:p.hp,maxHp:p.maxHp,x:p.x,z:p.z,team:p.team,...(this.team?{opponent:p.action?.target??this.engine.target(i),nextTarget:this.engine.target(i)}:{}),action:p.action?{...p.action}:null,cooldowns:{...p.cooldowns},guardUntil:p.guardUntil,dodgeUntil:p.dodgeUntil,ward:p.ward??0,used:{...p.used},dots:structuredClone(p.dots),silence:p.silence,weaken:p.weaken,cursed:p.cursed,sabotaged:p.sabotaged,freeze:p.freeze,ascension:p.ascension,riposteUntil:p.riposteUntil??0,queued:p.queued??null,skillCooldown:p.skillCooldown??this.engine.config.skillCooldown,range:this.engine.range(i),available:Object.fromEntries(['attack','skill','guard','dodge'].map(k=>[k,this.engine.available(i,k)])),queueable:Object.fromEntries(['attack','skill'].map(k=>[k,this.engine.canQueue(i,k)]))})),
  events:this.events.filter(e=>e.id>after).map(e=>({...e})),lastEventId:this.engine.serial};}
}
