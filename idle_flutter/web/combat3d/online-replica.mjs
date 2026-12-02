// Presentation-only replica: no combat simulation, RNG, damage or clock authority.
export class OnlineReplica {
 constructor({matchId,round,selfIndex,onInput}) {
  if(!matchId||!Number.isInteger(round)||![0,1].includes(selfIndex))throw Error('Invalid combat identity');
  this.matchId=matchId;this.round=round;this.selfIndex=selfIndex;this.onInput=onInput;
  this.time=0;this.serverTime=-Infinity;this.state='loading';this.players=[];this.events=[];
  this.lastEventId=0;this.sequence=0;this.winner=null;
 }
 localSide(side){return side===0||side===1?(side===this.selfIndex?0:1):side;}
 accept(snapshot){
  if(snapshot?.type!=='combat_state'||snapshot.protocol!==2||snapshot.matchId!==this.matchId||snapshot.round!==this.round||snapshot.selfIndex!==this.selfIndex||!Number.isFinite(snapshot.serverTime)||snapshot.serverTime<this.serverTime||!Number.isFinite(snapshot.time)||snapshot.time<this.time||snapshot.players?.length!==2)return false;
  this.receivedAt=performance.now();this.serverTime=snapshot.serverTime;this.time=snapshot.time;this.state=snapshot.state;
  this.winner=this.localSide(snapshot.winner);this.sequence=Math.max(this.sequence,snapshot.ack||0);
  const order=[this.selfIndex,1-this.selfIndex];
  this.players=order.map(i=>{const p=structuredClone(snapshot.players[i]);if(this.selfIndex===1)p.x=-p.x;if(p.action){p.action.actor=this.localSide(p.action.actor);p.action.target=this.localSide(p.action.target);}return p;});
  this.cards=order.map(i=>structuredClone(snapshot.cards[i]));
  for(const event of [...snapshot.events].sort((a,b)=>a.id-b.id)){
   if(event.id<=this.lastEventId)continue;
   this.events.push({...structuredClone(event),actor:this.localSide(event.actor),target:this.localSide(event.target),...(event.type==='finish'?{winner:this.localSide(event.winner)}:{})});
   this.lastEventId=event.id;
  }
  return true;
 }
 request(side,action){
  if(side!==0||this.state!=='running'||!['attack','skill','guard','dodge'].includes(action))return false;
  this.onInput({type:'combat_input',matchId:this.matchId,round:this.round,seq:++this.sequence,action});return true;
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
