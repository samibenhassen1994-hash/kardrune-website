import {RealtimeDuel} from './realtime-engine.mjs';
export class TeamBattle extends RealtimeDuel {
 constructor(roster,settings={},timings=[]){if(roster.length!==6)throw Error('Servono tre avatar per squadra');super(roster,settings,timings);}
 // Six staggered offsets in 60 Hz ticks. Both teams total 270 ticks.
 // Mirror the opening by initiative so neither socket seat always goes first.
 reset(){super.reset();this.players.forEach((p,i)=>{p.team=i<3?0:1;p.x=i<3?-2.2:2.2;p.z=(i%3-1)*3.6;p.nextAuto=this.config.officialTeam?[6,98,166,15,80,175][(i+(this.config.starter===1?3:0))%6]/60:[.1,.6,1.1,.25,.5,1.05][i];});}
 target(i){const p=this.players[i];if(this.config.officialTeam&&this.players[p.focus]?.hp>0)return p.focus;const enemies=this.players.map((q,j)=>({q,j})).filter(({q})=>q.team!==p.team&&q.hp>0);return enemies.sort((a,b)=>Math.abs(a.q.z-p.z)-Math.abs(b.q.z-p.z)||a.j-b.j)[0]?.j??(i<3?3:0);}
 range(){return 100;}
 request(i,kind){return kind==='skill'&&super.request(i,kind);}
 start(){if(this.state!=='ready')return;this.state='running';this.emit('start',null,null);if(this.config.officialTeam)return;for(let i=0;i<6;i++)if(['C3','C5','D3','R1'].includes(this.players[i].skill))this.activate(i,i);}
 cpu(){for(let i=3;i<6;i++){const p=this.players[i];if(p.hp<=0||this.time<p.reactAt)continue;p.reactAt=this.time+1.5+this.random();if(this.random()>.4)this.request(i,'skill');}}
 step(){if(this.state!=='running')return;this.time=++this.tick/60;if(this.time>=this.config.duration){this.finish('timeout');return;}
  for(let i=0;i<6;i++){const p=this.players[i];if(p.hp<=0)continue;if(p.action&&this.time>=p.action.endAt){this.emit('action_end',i,p.action.target,{actionId:p.action.id});p.action=null;}if(p.queued&&this.available(i,p.queued)){const kind=p.queued;p.queued=null;this.input(i,kind);}}
  // Independent phases, identical attack interval for both teams. Skills delay only their owner.
  for(let i=0;i<6;i++){const p=this.players[i];if(p.hp>0&&!p.action&&this.time+1e-8>=p.nextAuto)this.begin(i,'auto');}
  const due=this.players.map((p,i)=>({p,i,a:p.action})).filter(({p,a})=>p.hp>0&&a&&!a.done&&this.time>=a.impactAt);
  for(const {i,a}of due){a.done=true;if(this.players[a.target].hp>0)this.hit(i,a);}
  this.players.forEach((p,i)=>{if(p.hp<=0&&!p.dead){p.dead=true;p.action=null;p.queued=null;this.emit('death',i,i);}});
  if([0,1].some(team=>!this.players.some(p=>p.team===team&&p.hp>0))){this.finish('ko');return;}if(this.config.cpu)this.cpu();
 }
 finish(reason){const hp=[0,1].map(t=>this.players.filter(p=>p.team===t).reduce((s,p)=>s+p.hp/p.maxHp,0));this.winner=Math.abs(hp[0]-hp[1])<1e-8?'draw':hp[0]>hp[1]?0:1;this.state='finished';for(const p of this.players){p.action=null;p.queued=null;}this.emit('finish',null,null,{reason,winner:this.winner});}
}
