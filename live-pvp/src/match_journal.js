import {TeamDraft} from './team_draft.js';
import {OnlineDuel} from './online_duel.js';

const prefix='live3d:';
const playerFields=['teamCards','uid','name','avatar','deck','used','chosen','nextBlessing','isBot','points','style','startPoints','lastHand','lastLock','lastPrepare','lastRound','graceUntil'];
const matchFields=['sceneReady','sceneStart','phase','team','draft','id','round','scores','initiative','combatBlessings','loadDeadline','readyDeadline','botChoice','selectDeadline','terminal'];
function pick(object,keys){
 return Object.fromEntries(keys.filter(k=>object[k]!==undefined).map(k=>[k,object[k]]));
}
export function saveMatch(lobby,match){
 if(match.protocol!==2||!lobby.state.storage?.put)return;
 const snapshot={...pick(match,matchFields),version:1,savedAt:Date.now(),
  awaiting:match.awaiting?[...match.awaiting]:null,loading:match.combatLoading?[...match.combatLoading]:null,
  duel:match.combat?.checkpoint()??null,players:match.players.map(p=>pick(p,playerFields))};
 // Durable Object output gates commit this write before subsequent socket messages.
 lobby.state.waitUntil(lobby.state.storage.put(prefix+match.id,snapshot));
}
export function removeMatch(lobby,match){
 if(match.protocol===2&&lobby.state.storage?.delete)return lobby.state.storage.delete(prefix+match.id);
}
export async function recoverMatches(lobby){
 const saved=await lobby.state.storage.list({prefix});
 const now=Date.now();
 // Finish interrupted result writes before rebuilding any newer session for that UID.
 const snapshots=[...saved.values()].sort((a,b)=>Number(!!b.terminal)-Number(!!a.terminal));
 for(const s of snapshots){
  if(s.version!==1)throw Error('Unsupported live match checkpoint');
  const match={...pick(s,matchFields),protocol:2,players:s.players,initializing:false,
   awaiting:s.awaiting?new Set(s.awaiting):null,combatLoading:s.loading?new Set(s.loading):null};
  if(match.draft)match.draft=Object.assign(Object.create(TeamDraft.prototype),match.draft);
  lobby.matches.set(match.id,match);
  const humans=match.players.filter(p=>!p.isBot);
  for(const p of match.players){
   p.protocol=2;p.match=match;p.lastSeen=now;
   if(p.isBot)continue;
   lobby.sockets.set(p.uid,p);
   // A storage snapshot can be old while clients legitimately load or replay.
   p.graceUntil=p.graceUntil||now+30000;
  }
  if(match.terminal){await lobby.finish(match,match.terminal.reason,match.terminal.leaverUid);continue;}
  const resumeDeadline=Math.max(...humans.map(p=>p.graceUntil));
  match.recoveryTimer=setTimeout(()=>{
   if(!lobby.matches.has(match.id))return;
   const absent=humans.filter(p=>p.graceUntil);
   if(absent.length===humans.length){lobby.finish(match,'server_interrupted');}
   else if(absent.length)lobby.drop(absent[0],true);
  },Math.max(1,resumeDeadline-now));
  if(match.awaiting){lobby.armRoundReady(match);continue;}
  if(match.combatLoading){lobby.armLoading(match);continue;}
  if(s.duel){
   match.combat=OnlineDuel.restore(s.duel);
   lobby.runCombatClock(match);continue;
  }
  if(match.team&&!match.draft.done)lobby.armDraft(match);else lobby.armSelection(match);
 }
}
