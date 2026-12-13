// Presentation-only replica: no combat simulation, RNG, damage or clock authority.
export class OnlineReplica {
 constructor({matchId,round,selfIndex,onInput,team=false}) {
  if(!matchId||!Number.isInteger(round)||![0,1].includes(selfIndex))throw Error('Invalid combat identity');
  this.team=team;this.config={duration:team?120:60,skillCooldown:12};
  this.matchId=matchId;this.round=round;this.selfIndex=selfIndex;this.onInput=onInput;
  this.time=0;this.serverTime=-Infinity;this.state='loading';this.players=[];this.events=[];
  this.lastEventId=0;this.sequence=0;this.winner=null;
 }
 localActor(side){return this.team&&Number.isInteger(side)?(this.selfIndex===1?(side+3)%6:side):this.localSide(side);}
 target(i){return this.players[i]?.action?.target??this.players[i]?.opponent??this.players.findIndex((p,j)=>Math.floor(j/3)!==Math.floor(i/3)&&p.hp>0);}
 localSide(side){return side===0||side===1?(side===this.selfIndex?0:1):side;}
 accept(snapshot){
  if(snapshot?.type!=='combat_state'||snapshot.protocol!==2||snapshot.matchId!==this.matchId||snapshot.round!==this.round||snapshot.selfIndex!==this.selfIndex||!Number.isFinite(snapshot.serverTime)||snapshot.serverTime<this.serverTime||!Number.isFinite(snapshot.time)||snapshot.time<this.time||snapshot.players?.length!==(this.team?6:2))return false;
  this.receivedAt=performance.now();this.serverTime=snapshot.serverTime;this.time=snapshot.time;this.state=snapshot.state;
  this.winner=this.localSide(snapshot.winner);this.sequence=Math.max(this.sequence,snapshot.ack||0);
  const order=this.team?(this.selfIndex===0?[0,1,2,3,4,5]:[3,4,5,0,1,2]):[this.selfIndex,1-this.selfIndex];
  this.players=order.map(i=>{const p=structuredClone(snapshot.players[i]);if(this.selfIndex===1)p.x=-p.x;if(this.team){p.team=this.localSide(p.team);if(Number.isInteger(p.nextTarget))p.nextTarget=this.localActor(p.nextTarget);if(Number.isInteger(p.opponent))p.opponent=this.localActor(p.opponent);}if(p.action){p.action.actor=this.localActor(p.action.actor);p.action.target=this.localActor(p.action.target);}return p;});
  if(snapshot.summary)this.summary={mvp:this.localActor(snapshot.summary.mvp),players:order.map(i=>structuredClone(snapshot.summary.players[i]))};
  this.cards=order.map(i=>structuredClone(snapshot.cards[i]));
  for(const event of [...snapshot.events].sort((a,b)=>a.id-b.id)){
   if(event.id<=this.lastEventId)continue;
   this.events.push({...structuredClone(event),actor:this.localActor(event.actor),target:this.localActor(event.target),...(event.type==='finish'?{winner:this.localSide(event.winner)}:{})});
   this.lastEventId=event.id;
  }
  return true;
 }
 focus(actor,target){
  if(!this.team||this.state!=='running'||![0,1,2].includes(actor)||![3,4,5].includes(target)||!this.players[actor]?.hp||!this.players[target]?.hp)return;
  this.onInput({type:'combat_input',matchId:this.matchId,round:this.round,seq:++this.sequence,action:'target',actor:this.localActor(actor),target:this.localActor(target)});
 }
 request(side,action){
  if(this.team&&action!=='skill')return false;
  if((this.team?(!Number.isInteger(side)||side<0||side>2):side!==0)||this.state!=='running'||!['attack','skill','guard','dodge'].includes(action))return false;
  this.onInput({type:'combat_input',matchId:this.matchId,round:this.round,seq:++this.sequence,action,...(this.team?{actor:this.selfIndex*3+side}:{})});return true;
 }
 // Smooth motion between 10 Hz snapshots. HP, cooldowns and hit outcomes stay authoritative.
 get presentationTime(){
  return this.state==='running'?this.time+Math.min(.1,(performance.now()-this.receivedAt)/1000):this.time;
 }
 available(side,kind){return this.state==='running'&&!!this.players[side]?.available?.[kind];}
 canQueue(side,kind){return this.state==='running'&&!!this.players[side]?.queueable?.[kind];}
 range(side){return this.players[side]?.range??0;}
 drain(){return this.events.splice(0);}
}
