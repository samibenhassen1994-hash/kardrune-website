// Server-only draft; decks arrive already shuffled and ownership-verified.
export const DRAFT_CHOICE_MS=10000;
export class TeamDraft {
 constructor(decks,starter,now){
  if(![0,1].includes(starter)||!Number.isFinite(now)||decks?.length!==2||decks.some(d=>d.length!==9||new Set(d.map(c=>c.id)).size!==9))throw Error('Invalid team draft');
  this.decks=structuredClone(decks);this.starter=starter;this.turn=0;
  this.teams=[[],[]];this.used=[[],[]];this.deadline=now+DRAFT_CHOICE_MS;
 }
 get done(){return this.turn===6;}
 get activeSide(){return this.done?null:(this.starter+this.turn)%2;}
 hand(){return this.done?[]:this.decks[this.activeSide].filter(c=>!this.used[this.activeSide].includes(c.id)).slice(0,3);}
 pick(side,id,now){
  if(this.done||side!==this.activeSide||!Number.isFinite(now)||now>=this.deadline||now<this.deadline-DRAFT_CHOICE_MS)return false;
  return this.commit(id,now);
 }
 commit(id,now){
  const hand=this.hand(),card=hand.find(c=>c.id===id);if(!card)return false;
  const side=this.activeSide;this.teams[side].push(card);this.used[side].push(...hand.map(c=>c.id));
  this.turn++;this.deadline=this.done?null:now+DRAFT_CHOICE_MS;return true;
 }
 expire(now,random){
  if(this.done||!Number.isFinite(now)||now<this.deadline)return false;
  const hand=this.hand();return this.commit(hand[Math.floor(random()*hand.length)].id,now);
 }
 snapshot(side){
  if(![0,1].includes(side))throw Error('Invalid participant');
  return structuredClone({turn:this.turn,activeSide:this.activeSide,deadline:this.deadline,done:this.done,
   teams:this.teams,hand:side===this.activeSide?this.hand():[],usedCount:this.used[side].length});
 }
}
