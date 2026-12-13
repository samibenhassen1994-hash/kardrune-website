// Experimental local rules. Original catalogs are read-only snapshots; no online state.
import {CARD_STAT_LIMITS} from './rules/card_stat_limits.mjs';
import {SKILL_BY_ID,OLYMPUS_HEROES} from './rules/skill_catalog.mjs';
import {TEST_BALANCE as BALANCE} from './test-balance.mjs';
export const DEFAULTS={duration:60,seed:2026,hp:700,attack:70,crit:15,autoInterval:2.4,autoDamage:.25,manualDamage:.95,skillDamage:1,criticalMultiplier:2,attackCooldown:5,guardCooldown:14,guardDuration:.25,guardReduction:.65,dodgeCooldown:16,dodgeWindow:.25,dodgeBase:.3,dodgeCap:.85,perfectWindow:.16,perfectBonus:.5,skillCooldown:14,initialCharge:8,reaction:.6,difficulty:'easy',cpu:true};
export const ACTIVE=new Set(['N2','N4','N5','E1','E4','L1','L2','L3','L4','L5','U1','U3','D1','D2','D4','D5','D6']);
// These manual skills only heal or defend; they have one charge per duel.
export const SINGLE_USE=new Set(['N4','D2','D4','D6']);
export const compatible=(hero,id)=>!!SKILL_BY_ID[id]&&(OLYMPUS_HEROES[hero]?OLYMPUS_HEROES[hero].skillId===id:!id.startsWith('D'));
export function skillMode(id){return ACTIVE.has(id)?'Attiva sperimentale':(['C3','C5','R1','D3','U5'].includes(id)?'Passiva':'Condizionale');}
export function adaptation(id){const detail={N4:'Cura il 20% degli HP massimi, una volta.',D6:'Cura il 20% degli HP massimi, una volta; sostituisce la cura automatica.',D2:'Guardia manuale e barriera pari al 18% degli HP massimi; sostituisce i bonus al primo colpo.',D4:'Guardia manuale e barriera pari al 18% degli HP massimi; sostituisce la difesa automatica.',E1:'Il colpo aggiuntivo al 50% è garantito all’attivazione.',U1:'Il colpo aggiuntivo al 70% avviene all’attivazione.',L5:'Salta un attacco nemico quando la skill va a segno.',D1:'Nel test: +8% ATK e +8 al primo colpo. SKILL aggiunge un attacco.',D5:'Nel test: +8% ATK e +8 al primo colpo. SKILL aggiunge un attacco.'}[id]||'';return ACTIVE.has(id)?(SINGLE_USE.has(id)?'Nel test: un solo utilizzo per duello; sostituisce il trigger automatico. ':'Nel test: attacco riutilizzabile dopo la ricarica; sostituisce il trigger automatico. ')+detail+' Nessun bonus alla carta successiva nel singolo duello.':(['R1','D3'].includes(id)?'Nel test: cura il 18% del danno effettivo. ':'')+'Trigger automatico. Il pulsante SKILL non ripete questo bonus. Le durate in azioni seguono gli attacchi del portatore.';}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function validateSettings(input={}){const c={...DEFAULTS,...input};const bounds={duration:[5,180],seed:[0,4294967295],hp:[50,5000],attack:[1,300],crit:[0,CARD_STAT_LIMITS[3].crit[1]],autoInterval:[.5,10],autoDamage:[.05,3],manualDamage:[.05,3],skillDamage:[.05,3],criticalMultiplier:[1,4],attackCooldown:[.5,30],guardCooldown:[.5,30],guardDuration:[.1,5],guardReduction:[0,.9],dodgeCooldown:[.5,30],dodgeWindow:[.1,2],dodgeBase:[0,1],dodgeCap:[0,1],perfectWindow:[0,.5],perfectBonus:[0,.8],skillCooldown:[3,40],initialCharge:[0,20],reaction:[.1,3]};for(const [key,[a,b]]of Object.entries(bounds))if(!Number.isFinite(c[key])||c[key]<a||c[key]>b)throw Error('Parametro non valido: '+key);if(!['easy','normal','hard'].includes(c.difficulty))throw Error('Difficoltà non valida');return c;}
export class RealtimeDuel{
 constructor(roster,settings={},timings=[]){this.config=validateSettings(settings);if(!Array.isArray(roster)||![2,6].includes(roster.length))throw Error('Servono due o sei combattenti');for(const r of roster)if(r.skillCooldown!==undefined&&(!Number.isFinite(r.skillCooldown)||r.skillCooldown<3||r.skillCooldown>40))throw Error('Ricarica skill non valida');this.roster=structuredClone(roster);this.timings=timings;this.reset();}
 reset(){this.nextAutoBeat=null;this.time=0;this.tick=0;this.serial=0;this.events=[];this.rng=this.config.seed>>>0;this.state='ready';this.winner=null;this.players=this.roster.map((r,i)=>{if(!compatible(r.hero,r.skill))throw Error('Skill incompatibile: '+r.hero+'/'+r.skill);const hp=r.hp??this.config.hp,attack=r.attack??this.config.attack,crit=r.crit??this.config.crit;if(!Number.isFinite(hp)||hp<50||hp>5000||!Number.isFinite(attack)||attack<1||attack>300||!Number.isFinite(crit)||crit<0||crit>25)throw Error('Statistiche fuori limite');return {...r,hp:hp+(!this.config.officialTeam&&r.skill==='C3'?15:0),maxHp:hp+(!this.config.officialTeam&&r.skill==='C3'?15:0),attack,crit,x:i?2.2:-2.2,action:null,nextAuto:0,cooldowns:{attack:0,skill:this.config.initialCharge,guard:0,dodge:0},guardUntil:0,dodgeUntil:0,dodgeAt:-100,used:{},hits:0,attacks:0,shield:{C2:1,R3:1,E2:2,U4:2}[r.skill]||0,dots:[],weaken:0,silence:0,freeze:0,cursed:false,sabotaged:false,ascension:0,arcane:0,guaranteed:false,reactAt:0};});}
 random(){this.rng=(Math.imul(1664525,this.rng)+1013904223)>>>0;return this.rng/4294967296;}
 emit(type,actor,target,detail={}){const e={id:++this.serial,tick:this.tick,time:this.time,type,actor,target,...detail};this.events.push(e);return e;}
 target(i){return 1-i;}
 start(){if(this.state!=='ready')return;this.state='running';this.emit('start',null,null);for(let i=0;i<2;i++)if(['C3','C5','D3','R1'].includes(this.players[i].skill))this.activate(i,i);}
 drain(){return this.events.splice(0);}
 effectiveCrit(p){return clamp(p.crit+(this.effect(p)==='C5'?3:0)-(p.sabotaged?10:0),0,CARD_STAT_LIMITS[3].crit[1]);}
 effect(p){return !this.config.officialTeam||p.used.armed?p.skill:null;}
 canCast(p){return (ACTIVE.has(p.skill)||this.config.officialTeam&&!p.used.armed)&&!p.silence&&!(SINGLE_USE.has(p.skill)&&p.used.manualSkill);}
 activate(i,target=this.target(i),detail={}){if(this.config.officialTeam&&!detail.manual)return;this.emit('skill',i,target,{skillId:this.players[i].skill,...detail});}
 canQueue(i,kind){const p=this.players[i];return ['attack','skill'].includes(kind)&&this.state==='running'&&p.hp>0&&!p.queued&&p.cooldowns[kind]<=this.time&&(kind!=='skill'||this.canCast(p));}
 request(i,kind){if(this.players[i].queued&&['attack','skill'].includes(kind))return false;if(this.input(i,kind))return true;if(!this.canQueue(i,kind))return false;this.players[i].queued=kind;this.emit('queued',i,this.target(i),{kind});return true;}
 available(i,kind){const p=this.players[i],offense=['attack','skill'].includes(kind);return this.state==='running'&&p.hp>0&&p.cooldowns[kind]<=this.time&&(!offense||p.guardUntil<=this.time&&p.dodgeUntil<=this.time&&Math.abs(p.x-this.players[this.target(i)].x)<=this.range(i)+.15)&&(kind!=='skill'||this.canCast(p))&&(!p.action||['guard','dodge'].includes(kind)&&p.action.kind==='auto');}
 input(i,kind){if(!['attack','skill','guard','dodge'].includes(kind)||!this.available(i,kind))return false;const p=this.players[i],c=this.config;if(['attack','skill'].includes(kind)&&Math.abs(p.x-this.players[this.target(i)].x)>this.range(i)+.15)return false;
 p.cooldowns[kind]=this.time+(kind==='skill'?(p.skillCooldown??c.skillCooldown):c[kind+'Cooldown']);
 if(kind==='guard'||kind==='dodge'){if(p.action){this.emit('interrupt',i,this.target(i),{actionId:p.action.id});p.action=null;}p.guardUntil=0;p.dodgeUntil=0;if(kind==='guard')p.guardAt=this.time;p[kind==='guard'?'guardUntil':'dodgeUntil']=this.time+(kind==='guard'?c.guardDuration:c.dodgeWindow);if(kind==='dodge')p.dodgeAt=this.time;this.emit(kind,i,this.target(i));return true;}
 if(kind==='skill'&&SINGLE_USE.has(p.skill)&&!p.freeze)p.used.manualSkill=true;
 this.begin(i,kind);return true;}
 range(i){return ['sam','athena','ares','nyra'].includes(this.players[i].hero)?3.6:4.3;}
 begin(i,kind){const p=this.players[i];if(p.freeze){p.freeze--;p.nextAuto=this.time+this.config.autoInterval;this.emit('skip',i,this.target(i),{reason:'Congelato'});return;}
 const presentationSkill=kind==='skill';
 const critical=p.guaranteed||this.random()<this.effectiveCrit(p)/100;p.guaranteed=false;
 const timing=presentationSkill?this.timings[i]?.skill:(critical?this.timings[i]?.criticalAttack||this.timings[i]?.attack:this.timings[i]?.attack);const impact=timing?.impact??.55,duration=Math.max(impact+.15,timing?.duration??.9);
 const event=this.emit('action',i,this.target(i),{kind,presentationSkill,critical,impactAt:this.time+impact,endAt:this.time+duration,skillId:presentationSkill?p.skill:null});p.action={...event,done:false};p.nextAuto=Math.max(this.time+this.config.autoInterval,event.endAt+.45);
 }
 heal(i,amount){const p=this.players[i];if(p.hp<=0)return;const value=Math.min(p.maxHp-p.hp,Math.max(0,Math.floor(amount)));p.hp+=value;if(value)this.emit('heal',i,i,{amount:value});}
 damage(i,j,raw,detail={}){const p=this.players[j];const amount=Math.min(p.hp,Math.max(0,Math.floor(raw)));p.hp-=amount;this.emit('damage',i,j,{amount,...detail});return amount;}
 hit(i,a){const p=this.players[i],q=this.players[a.target],j=a.target,c=this.config,manual=a.kind==='skill',enabled=!p.silence;
 const id=manual?p.skill:this.effect(p),defense=this.effect(q);
 const first=c.officialTeam?manual&&!p.used.firstSkill:p.attacks===0;
 const aliveBeforeDots=p.hp>0;
 for(const d of [...p.dots]){this.damage(d.source??j,i,d.amount,{dot:true,skillId:d.id});if(--d.left<=0)p.dots.splice(p.dots.indexOf(d),1);} // Existing DoT continues through silence.
 if(aliveBeforeDots&&p.hp<=0)return;
 if(p.silence)p.silence--;p.attacks++;
 if(manual&&c.officialTeam){
  p.used.firstSkill=true;
  if(!ACTIVE.has(id)){
   p.used.armed=true;
   if(id==='C3'){p.maxHp+=15;this.heal(i,15);}
   if(id==='E5')p.arcaneStart=p.attacks-1;
  }
 }
 if(manual){this.activate(i,j,{actionId:a.id,manual:true});if(id==='N4'||id==='D6'){this.heal(i,p.maxHp*BALANCE.healFraction);return;}if(id==='D2'||id==='D4'){p.ward=p.maxHp*BALANCE.wardFraction;p.guardAt=this.time;p.guardUntil=this.time+c.guardDuration;this.emit('guard',i,j);return;}}
 let attack=p.attack*(1-(p.cursed?.25:0))*(1-(p.weaken?.1:0))+p.attack*.15*p.ascension;
 if(id==='D1'||id==='D5')attack*=1+(c.officialTeam?(id==='D1'?.22:.12):BALANCE.divineAttackBonus);
 let critical=a.critical;
 let raw=attack,ignoreShield=false;
 if(enabled){if(id==='C1'&&first){raw+=8;this.activate(i);}if(id==='C4'&&p.hp<p.maxHp*.5&&!p.used.C4){raw+=10;p.used.C4=true;this.activate(i);}if(id==='N1'&&p.hp<p.maxHp*.5){raw*=1.15;this.activate(i);}if(id==='R5'&&q.hp>p.hp)raw*=1.2;
 if(manual&&id==='E4'){raw*=1.2;ignoreShield=true;}if(manual&&id==='L2'&&q.hp<q.maxHp*.3)raw*=1.5;
 if((id==='D1'||id==='D5')&&first)raw+=c.officialTeam?(id==='D1'?18:15):BALANCE.divineFirstHit;
 if(id==='E5'&&!p.used.E5){if(critical||p.attacks-(p.arcaneStart??0)===5){raw+=p.arcane;p.used.E5=true;this.activate(i);}else p.arcane=Math.min(30,p.arcane+10);}}
 if(p.weaken)p.weaken--;
 const multiplier=a.kind==='auto'?c.autoDamage:manual?c.skillDamage:c.manualDamage;
 let dodged=false;if(q.dodgeUntil>this.time){const perfect=this.time-q.dodgeAt<=c.perfectWindow;dodged=this.random()<Math.min(c.dodgeCap,c.dodgeBase+this.effectiveCrit(q)/100+(perfect?c.perfectBonus:0));q.dodgeUntil=0;this.emit('dodge_result',j,i,{success:dodged,perfect});}
 if(!dodged&&defense==='R2'&&!q.used.R2&&!q.silence&&this.random()<.25){dodged=true;q.used.R2=true;this.activate(j,i);}
 if(dodged){q.riposteUntil=this.time+BALANCE.riposteDuration;this.emit('miss',i,j);return;}
 if(critical&&defense==='U2'&&!q.used.U2&&!q.silence){critical=false;q.used.U2=true;this.activate(j,i);this.damage(j,i,q.attack*multiplier,{counter:true});}
 raw*=critical?c.criticalMultiplier:1;
 if(defense&&!ignoreShield&&q.shield&&!q.silence){const prior=raw;if(defense==='C2')raw=Math.max(0,raw-8);else raw*=1-({R3:.4,E2:.3,U4:.6}[defense]||0);q.shield--;this.activate(j,i);this.emit('block',j,i,{amount:Math.floor((prior-raw)*multiplier)});}
 if(q.guardUntil>this.time){const prior=raw;q.guardUntil=0;const perfect=this.time-(q.guardAt??-100)<=BALANCE.perfectGuardWindow;raw*=1-(perfect?Math.max(c.guardReduction,BALANCE.perfectGuardReduction):c.guardReduction);if(perfect)q.riposteUntil=this.time+BALANCE.riposteDuration;this.emit('block',j,i,{perfect,amount:Math.max(0,Math.floor(prior*multiplier)-Math.floor(raw*multiplier))});}
 if(a.kind==='attack'&&p.riposteUntil>this.time){raw*=1+BALANCE.riposteBonus;p.riposteUntil=0;this.emit('riposte',i,j);}
 let amount=raw*multiplier;if(q.ward>0){const blocked=Math.min(q.ward,amount);q.ward-=blocked;amount-=blocked;this.emit('block',j,i,{amount:blocked});}
 const actual=this.damage(i,j,amount,{critical,actionId:a.id});p.hits+=actual>0?1:0;
 if(actual>0){if(['R1','D3'].includes(id))this.heal(i,actual*(c.officialTeam?.12:BALANCE.lifesteal));
 if(defense==='N3'&&!q.used.N3&&!q.silence){q.used.N3=true;this.activate(j,i);this.damage(j,i,15,{counter:true});}
 if(defense==='E3'&&critical&&!q.used.E3&&!q.silence){q.used.E3=true;q.guaranteed=true;this.activate(j,i);}
 if(enabled){if(id==='R4'&&critical&&!p.used.R4){p.used.R4=true;q.dots.push({id,source:i,amount:12,left:2});this.activate(i);}
 if(manual){if(id==='N2')q.dots.push({id,source:i,amount:6,left:2});if(id==='U3')q.dots.push({id,source:i,amount:Math.min(35,q.maxHp*.1),left:3});if(id==='N5')q.weaken=2;if(id==='L1')q.cursed=true;if(id==='L3')q.silence=2;if(id==='L4')q.sabotaged=true;if(id==='L5')q.freeze=1;if(id==='E1'||id==='U1')this.damage(i,j,attack*(id==='E1'?.5:.7)*multiplier,{extra:true});}
 if(id==='U5'){p.ascension=Math.min(4,p.ascension+1);this.activate(i,i);}}}
 }
 cpu(){const p=this.players[1],q=this.players[0];if(this.time<p.reactAt)return;const factor={easy:2.2,normal:1.25,hard:.75}[this.config.difficulty];p.reactAt=this.time+this.config.reaction*factor*(.8+this.random()*.4);if(this.random()<({easy:.55,normal:.3,hard:.12}[this.config.difficulty]))return;const threat=q.action&&!q.action.done&&q.action.impactAt-this.time<=Math.min(this.config.dodgeWindow,this.config.guardDuration);
 if(threat&&this.request(1,'dodge'))return;if(threat&&this.request(1,'guard'))return;if(this.request(1,'skill'))return;this.request(1,'attack');}
 step(){if(this.state!=='running')return;this.tick++;this.time=this.tick/60;if(this.time>=this.config.duration){this.time=this.config.duration;this.finish('timeout');return;}
 for(let i=0;i<2;i++){const p=this.players[i],q=this.players[this.target(i)];if(p.action&&this.time>=p.action.endAt){this.emit('action_end',i,this.target(i),{actionId:p.action.id});p.action=null;}if(!p.action&&p.guardUntil<=this.time&&p.dodgeUntil<=this.time){const distance=Math.abs(p.x-q.x),range=this.range(i);if(distance>range)p.x+=Math.sign(q.x-p.x)*Math.min(1.2/60,(distance-range)/2);if(p.queued&&this.available(i,p.queued)){const kind=p.queued;p.queued=null;this.input(i,kind);}}}
 const inRange=this.players.every((p,i)=>Math.abs(p.x-this.players[this.target(i)].x)<=this.range(i)+.15);
 if(this.nextAutoBeat===null&&inRange)this.nextAutoBeat=this.time;
 if(this.nextAutoBeat!==null&&this.time+1e-8>=this.nextAutoBeat){this.nextAutoBeat+=this.config.autoInterval;for(let i=0;i<2;i++){const p=this.players[i];if(!p.action&&p.guardUntil<=this.time&&p.dodgeUntil<=this.time&&this.time+1e-8>=p.nextAuto&&Math.abs(p.x-this.players[this.target(i)].x)<=this.range(i)+.15)this.begin(i,'auto');}}
 // Resolve the whole due-impact batch before deciding a KO (including double KO).
 const due=this.players.map((p,i)=>({p,i,a:p.action})).filter(({a})=>a&&!a.done&&this.time>=a.impactAt);
 for(const {i,a}of due){a.done=true;this.hit(i,a);}
 if(this.players.some(p=>p.hp<=0)){this.finish('ko');return;}if(this.config.cpu)this.cpu();}
 advance(seconds){const target=Math.min(this.config.duration,this.time+seconds);while(this.state==='running'&&(this.tick+1)/60<=target+1e-8)this.step();}
 finish(reason){const [a,b]=this.players;this.winner=a.hp/a.maxHp===b.hp/b.maxHp?'draw':a.hp/a.maxHp>b.hp/b.maxHp?0:1;this.state='finished';for(const p of this.players){p.action=null;p.queued=null;}this.emit('finish',null,null,{reason,winner:this.winner});}
}









