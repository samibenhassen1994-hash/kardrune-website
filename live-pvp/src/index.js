import {matchAdventure} from './adventure.js';
import {TeamDraft,DRAFT_CHOICE_MS} from './team_draft.js';
import {saveMatch,recoverMatches,removeMatch} from './match_journal.js';
import {OnlineDuel,ONLINE_PROTOCOL} from './online_duel.js';
import {buildHand,resolveDuelFromStarter,pickWinner,rollInitiative,starterForRound} from './rules.js';
import {validSkillForCard,SKILL_BY_ID,SKILL_VERSION,OLYMPUS_HEROES} from '../../shared/skill_catalog.js';
import {effectiveCardStats} from '../../shared/card_stat_limits.js';
import {allocateBotName,botWaitMs,generateBotDeck,chooseBotCard} from './bot_policy.js';
import {botResultsReady} from '../../functions/api/_lib/bot_results.js';
const CHOOSE_MS=30000;
const MAX_ROUNDS=3;
const WINS_TO_WIN=2;
const PONG_GRACE_MS=18000;
const send=(ws,obj)=>{try{if(ws.readyState===1)ws.send(JSON.stringify(obj))}catch{}};
const secureRandom=()=>crypto.getRandomValues(new Uint32Array(1))[0]/0x100000000;
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  const adventure=url.pathname==='/adventure'&&env.ADVENTURE_LIVE==='true';
  if((!adventure&&url.pathname!=='/connect')||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')
   return new Response('WebSocket required',{status:426});
  const origin=request.headers.get('Origin')||'';
  if(!['https://kardrune.com','https://www.kardrune.com'].includes(origin))return new Response('Forbidden origin',{status:403});
  if(!adventure&&env.PVP_COMBAT3D_ENABLED==='true'&&url.searchParams.get('protocol')!==String(ONLINE_PROTOCOL))return new Response('Update Idle KardRune to play PvP 3D',{status:409});
  if(!adventure&&env.PVP_TEAM3_ENABLED==='true'&&url.searchParams.get('format')!=='team3')return new Response('Update Idle KardRune for 3vs3',{status:409});
  if(!adventure&&env.PVP_TEAM3_ENABLED==='true'&&env.PVP_TEAM_REVISION==='2'&&url.searchParams.get('rules')!=='2')return new Response('Update Idle KardRune for the sapphire initiative',{status:409});
  const ticket=url.searchParams.get('ticket');
  if(!ticket||!/^[0-9a-f-]{36}$/i.test(ticket))return new Response('Invalid ticket',{status:401});
  const row=await env.DB.prepare(adventure?`SELECT t.uid,(SELECT count(*) FROM adventure_extractions e
    WHERE e.uid=t.uid AND e.created_at>=?2-(?2%86400000)) AS daily
    FROM adventure_tickets t WHERE ticket=?1 AND expires_at>?2`:'SELECT uid FROM pvp_live_tickets WHERE ticket=? AND expires_at>?').bind(ticket,Date.now()).first();
  if(!row)return new Response('Ticket expired',{status:401});
  const result=await env.DB.prepare(adventure?'DELETE FROM adventure_tickets WHERE uid=? AND ticket=? AND expires_at>?':'DELETE FROM pvp_live_tickets WHERE uid=? AND ticket=? AND expires_at>?').bind(row.uid,ticket,Date.now()).run();
  if(result.meta?.changes!==1)return new Response('Ticket already used',{status:401});
  const deckRow=await env.DB.prepare('SELECT d.cards_json,s.save_json,p.display_name FROM pvp_decks d JOIN demo_saves s ON d.uid=s.uid JOIN players p ON p.uid=d.uid WHERE d.uid=? AND p.is_banned=0').bind(row.uid).first();
  if(!deckRow)return new Response('Deck unavailable',{status:403});
  const save=JSON.parse(deckRow.save_json),ids=JSON.parse(deckRow.cards_json);
  if(!Array.isArray(ids)||ids.length!==9||new Set(ids).size!==ids.length)return new Response('Invalid deck',{status:400});
  const deck=[];
  for(const id of ids){
   const [hero,stageText]=id.split(':'),stage=Number(stageText);
   const grant=await env.DB.prepare('SELECT attack,crit,skill_id,skill_version FROM skill_grants WHERE uid=? AND card_id=?').bind(row.uid,id).first();
   const attack=grant?.attack,crit=grant?.crit,skillId=grant?.skill_id;
   if(!save.owned?.includes(id)||!['sam','lira','rhea','dren','tor','aria','kael','neris','nyra','zeus','poseidon','hades','athena','ares','apollo'].includes(hero)||![1,2,3].includes(stage)||!Number.isInteger(attack)||attack<1||attack>100||!Number.isInteger(crit)||crit<0||crit>25)
    return new Response('Invalid card',{status:400});
   if(grant.skill_version!==SKILL_VERSION||!validSkillForCard(id,skillId,stage))return new Response('Skill grant unavailable',{status:409});
   if(OLYMPUS_HEROES[hero]&&(stage!==3||attack<60||crit<8))return new Response('Invalid divine card',{status:400});
   const effective=effectiveCardStats(stage,attack,crit);
   deck.push({id,hero,stage,...effective,skillId,skillRarity:SKILL_BY_ID[skillId].rarity,skillVersion:SKILL_VERSION});
  }
  if(adventure){
   const card=deck.find(c=>c.id===url.searchParams.get('card'));
   if(!card)return new Response('Card unavailable',{status:403});
   card.hp=[0,240,340,430][card.stage];
   card.daily=Number(row.daily)||0;
   card.orcBoss=env.ADVENTURE_ORC_ENABLED==='true'&&url.searchParams.get('boss')==='1';
   return env.ADVENTURE.get(env.ADVENTURE.idFromName(card.orcBoss?'adventure-orc-v1':'adventure-v1')).fetch('https://lobby/adventure',{headers:{Upgrade:'websocket','X-Player':row.uid,'X-Name':encodeURIComponent(deckRow.display_name||card.hero),'X-Card':JSON.stringify(card)}});
  }
  const realtime=env.PVP_COMBAT3D_ENABLED==='true'&&url.searchParams.get('protocol')===String(ONLINE_PROTOCOL);
  const id=env.LOBBY.idFromName('friendly-global-v1');
  const avatar=['player','guard','vassal','king'].includes(save.avatar)?save.avatar:'player';
  return env.LOBBY.get(id).fetch('https://lobby/connect',{headers:{Upgrade:'websocket','X-Combat-Protocol':realtime?String(ONLINE_PROTOCOL):'1','X-Resume-Match':url.searchParams.get('resume')||'','X-Player':row.uid,'X-Name':deckRow.display_name,'X-Avatar':avatar,'X-Deck':JSON.stringify(deck)}});
 }
};
// Separate Cloudflare namespace: no PvP journal, ranking or lobby heartbeat.
export class AdventureRoom {
 constructor(state,env){this.env=env;this.state=state;}
 fetch(request){
  if(this.env.ADVENTURE_LIVE!=='true'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')
   return new Response('Unavailable',{status:403});
  return matchAdventure(this,request);
 }
}
export class PvpLobby {
 constructor(state,env){
  this.state=state;this.env=env;this.waiting=null;this.matches=new Map();this.sockets=new Map();this.finishedSessions=new Map();
  if(state.blockConcurrencyWhile&&state.storage?.list)state.blockConcurrencyWhile(()=>recoverMatches(this));
  this.heartbeat=null;
 }
 updateHeartbeat(){
  const connected=[...this.sockets.values()].some(p=>!p.graceUntil&&p.ws?.readyState===1);
  if(connected&&!this.heartbeat)this.heartbeat=setInterval(()=>this.checkConnections(),5000);
  if(!connected&&this.heartbeat){clearInterval(this.heartbeat);this.heartbeat=null;}
 }
 release(player,code=1000){
  if(this.sockets.get(player.uid)!==player)return;
  this.sockets.delete(player.uid);
  clearTimeout(player.graceTimer);clearTimeout(player.botTimer);
  this.updateHeartbeat();
  try{player.ws?.close(code,'Session ended');}catch{}
 }
 async fetch(request){
  if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:426});
  const uid=request.headers.get('X-Player'),name=request.headers.get('X-Name'),avatar=request.headers.get('X-Avatar')||'player',deck=JSON.parse(request.headers.get('X-Deck')||'[]');
  if(!uid||deck.length!==9)return new Response('Invalid match participant',{status:400});
  // The Durable Object serializes requests to this lobby. Reject a second
  // session before creating a socket or touching the active match.
  const previous=this.sockets.get(uid);
  const resume=request.headers.get('X-Resume-Match');
  const completed=this.finishedSessions.get(uid);
  if(resume && completed?.matchId===resume && completed.until>Date.now()){
   const pair=new WebSocketPair();pair[1].accept();send(pair[1],completed.event);pair[1].close(1000,'Completed');
   return new Response(null,{status:101,webSocket:pair[0]});
  }
  const returning=previous && previous.protocol===2 && previous.match?.id===resume && previous.graceUntil>Date.now();
  if((previous&&!returning)||(resume&&!returning)){
   const pair=new WebSocketPair(),client=pair[0],server=pair[1];server.accept();
   send(server,{type:'error',code:resume?'resume_unavailable':'account_session_active'});
   server.close(4009,'Account session active');
   return new Response(null,{status:101,webSocket:client});
  }
  const pair=new WebSocketPair(),client=pair[0],server=pair[1];server.accept();
  for(let i=deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]]}
  const player=returning?previous:{protocol:request.headers.get('X-Combat-Protocol')==='2'?2:1,uid,name,avatar,deck,ws:server,used:[],chosen:null,nextBlessing:null,match:null,lastSeen:Date.now()};
  clearTimeout(player.graceTimer);player.graceUntil=0;player.ws=server;player.lastSeen=Date.now();
  this.sockets.set(uid,player);this.updateHeartbeat();
  server.addEventListener('message',event=>{
   if(this.sockets.get(uid)!==player||player.ws!==server)return;
   player.lastSeen=Date.now();
   try{
    if(typeof event.data!=='string'||event.data.length>500)return;
    const data=JSON.parse(event.data);
    if(data?.type==='play'&&typeof data.id==='string')this.play(player,data.id);
    else if(data?.type==='scene_ready')this.sceneReady(player,data);
    else if(data?.type==='combat_ready'){
     if(player.match?.combat && player.match.id===data.matchId && player.match.round===data.round)this.syncCombat(player);
     else this.combatReady(player,data);
    }
    else if(data?.type==='surrender' && player.match)this.drop(player,true);
    else if(data?.type==='combat_input')this.combatInput(player,data);
    else if(data?.type==='combat_sync'&&player.match?.combat)this.syncCombat(player);
    else if(data?.type==='ready')this.ready(player);
    else if(data?.type==='pong'){} // Heartbeat acknowledgement.
   }catch{send(server,{type:'error',message:'Invalid action'})}
  });
  server.addEventListener('close',()=>{if(player.ws===server)this.drop(player);});
  server.addEventListener('error',()=>{if(player.ws===server)this.drop(player);});
  if(returning){
   saveMatch(this,player.match);
   const prepare=player.lastPrepare?{...player.lastPrepare,attempts:player.lastPrepare.phase==='initiative'?player.lastPrepare.attempts:[]}:null;
   for(const event of [player.lastHand,player.lastLock,prepare,player.lastRound])if(event)send(server,event);
   if(player.match.combat&&!player.match.awaiting&&!player.match.combatTimer)this.runCombatClock(player.match);
   return new Response(null,{status:101,webSocket:client});
  }
  const waiting=this.waiting;this.waiting=null;
  if(waiting&&waiting.uid!==uid&&this.sockets.get(waiting.uid)===waiting){
   this.startMatch(waiting,player);
  }else{this.waiting=player;send(server,{type:'waiting'});
   // Enable only after the bot history/ranking migration is installed.
   if(this.env.PVP_BOTS_ENABLED==='true')player.botTimer=setTimeout(()=>{
    const job=this.matchBot(player);this.state.waitUntil?.(job);
   },botWaitMs(secureRandom));
  }
  return new Response(null,{status:101,webSocket:client});
 }
 startMatch(waiting,player){
   clearTimeout(waiting.botTimer);clearTimeout(player.botTimer);
   waiting.used=[];player.used=[];
   waiting.nextBlessing=null;player.nextBlessing=null;
   const initiative=rollInitiative(secureRandom);
   const match={protocol:waiting.protocol===2&&player.protocol===2?2:1,id:crypto.randomUUID(),players:[waiting,player],round:0,scores:[0,0],selectTimer:null,readyTimer:null,awaiting:null,initiative,initializing:true};
   waiting.match=match;player.match=match;this.matches.set(match.id,match);
   const launch=()=>{
   if(!this.matches.has(match.id))return;
   match.initializing=false;
   send(waiting.ws,{type:'dice',team:match.protocol===2&&this.env.PVP_TEAM3_ENABLED==='true',protocol:match.protocol,rolls:initiative.rolls,attempts:initiative.attempts,
    starter:initiative.starter,matchId:match.id});
   send(player.ws,{type:'dice',team:match.protocol===2&&this.env.PVP_TEAM3_ENABLED==='true',protocol:match.protocol,rolls:[...initiative.rolls].reverse(),
    attempts:initiative.attempts.map(rolls=>[...rolls].reverse()),
    starter:1-initiative.starter,matchId:match.id});
   if(match.protocol===2&&this.env.PVP_TEAM3_ENABLED==='true'){match.team=true;match.round=0;match.phase='initiative';match.draft=new TeamDraft(match.players.map(p=>p.deck),initiative.starter,Date.now());this.publishDraft(match);this.prepareCombat(match,[]);}else this.next(match);
   };
   // Reserve both sessions synchronously, then snapshot starting leagues.
   // Old databases keep the original path; migration enables only snapshots,
   // not bot matchmaking (which additionally requires the explicit flag).
   const job=(async()=>{
    if(await botResultsReady(this.env.DB)){
     await this.env.DB.batch(match.players.filter(p=>!p.isBot).map(p=>this.env.DB.prepare(
      'INSERT INTO pvp_match_starts(match_id,uid,points) SELECT ?,?,COALESCE((SELECT points FROM pvp_rankings WHERE uid=?),0)'
     ).bind(match.id,p.uid,p.uid)));
    }
    launch();
   })().catch(error=>{console.error('Match initialization failed',error);this.finish(match,'initialization_failed');});
   this.state.waitUntil?.(job);
   return job;
 }
 async matchBot(player){
  const eligible=()=>this.waiting===player&&!player.match&&this.sockets.get(player.uid)===player;
  if(!eligible())return;
  try{
   // Fail closed until the bot result writer and schema are installed.
   const schema=await this.env.DB.prepare("SELECT value FROM pvp_ranked_meta WHERE key='bot_results_v1'").first();
   if(schema?.value!=='ready')return;
   const rank=await this.env.DB.prepare('SELECT points FROM pvp_rankings WHERE uid=?').bind(player.uid).first();
   const name=await allocateBotName(this.state.storage,player.uid);
   // Storage awaits allow real matchmaking/cancellation to run first.
   if(!eligible())return;
   const points=Number(rank?.points)||0;
   const bot={uid:`virtual:${crypto.randomUUID()}`,isBot:true,name,
    avatar:['player','guard','vassal','king'][Math.floor(secureRandom()*4)],
    deck:generateBotDeck(points,secureRandom),points,
    style:['aggressive','defensive','strategic'][Math.floor(secureRandom()*3)],
    protocol:player.protocol,used:[],chosen:null,nextBlessing:null,match:null};
   player.startPoints=points;
   this.waiting=null;await this.startMatch(player,bot);
  }catch(error){console.error('Bot matchmaking unavailable',error);}
 }
 checkConnections(){
  const now=Date.now();
  for(const [uid,s] of this.finishedSessions)if(s.until<=now)this.finishedSessions.delete(uid);
  for(const player of this.sockets.values()){
   if(player.graceUntil)continue;
   if(now-player.lastSeen>PONG_GRACE_MS){
    this.drop(player);
   }else send(player.ws,{type:'ping'});
  }
 }
 clearTimers(match){clearTimeout(match.combatLoadTimer);match.combatLoadTimer=null;clearInterval(match.combatTimer);match.combatTimer=null;clearTimeout(match.selectTimer);clearTimeout(match.readyTimer);clearTimeout(match.botTimer);match.selectTimer=null;match.readyTimer=null;match.botTimer=null}
 drop(player,immediate=false){
  if(this.sockets.get(player.uid)!==player)return;
  if(!immediate && player.match?.protocol===2 && this.matches.has(player.match.id)){
   if(!player.graceUntil){
    player.graceUntil=Date.now()+30000;saveMatch(this,player.match);
    this.updateHeartbeat();
    if(player.match.players.every(p=>p.isBot||p.graceUntil)){
     clearInterval(player.match.combatTimer);player.match.combatTimer=null;
    }
    try{player.ws?.close(4001,'Connection lost');}catch{}
    player.graceTimer=setTimeout(()=>this.drop(player,true),30000);
   }
   return;
  }
  this.release(player);
  if(this.waiting===player)this.waiting=null;
  const match=player.match;if(!match||!this.matches.has(match.id))return;
  this.finish(match,'opponent_disconnected',player.uid);
 }
 next(match){
  if(!this.matches.has(match.id))return;
  this.clearTimers(match);
  // Best-of-three: finish as soon as someone has two round wins.
  // A third round is the maximum, including when one ends in a draw.
  if(match.scores.some(s=>s>=WINS_TO_WIN)||match.round>=MAX_ROUNDS){
   this.finish(match,'completed');return;
  }
  const [a,b]=match.players;
  const handA=buildHand(a.deck,a.used),handB=buildHand(b.deck,b.used);
  if(!handA.length||!handB.length){this.finish(match,'completed');return}
  match.combat=null;match.awaiting=null;match.round++;a.chosen=null;b.chosen=null;
  for(const p of match.players){p.lastLock=null;p.lastPrepare=null;p.lastRound=null;}
  const deadline=Date.now()+CHOOSE_MS;
  send(a.ws,a.lastHand={type:'hand',round:match.round,playerName:a.name,playerAvatar:a.avatar,opponent:b.name,opponentAvatar:b.avatar,score:match.scores,hand:handA,deckSize:a.deck.length,usedCount:a.used.length,nextBlessing:a.nextBlessing??null,durationMs:CHOOSE_MS,deadline,matchId:match.id});
  send(b.ws,b.lastHand={type:'hand',round:match.round,playerName:b.name,playerAvatar:b.avatar,opponent:a.name,opponentAvatar:a.avatar,score:[...match.scores].reverse(),hand:handB,deckSize:b.deck.length,usedCount:b.used.length,nextBlessing:b.nextBlessing??null,durationMs:CHOOSE_MS,deadline,matchId:match.id});
  match.selectDeadline=deadline;
  const bot=match.players.find(p=>p.isBot);
  match.botChoice=null;
  if(bot){
   const index=match.players.indexOf(bot),hand=buildHand(bot.deck,bot.used);
   const id=chooseBotCard({hand,remaining:bot.deck.filter(c=>!bot.used.includes(c.id)),
    points:bot.points,style:bot.style,score:[match.scores[index],match.scores[1-index]]},secureRandom);
   match.botChoice={id,at:Date.now()+Math.floor(secureRandom()*15001)};
  }
  saveMatch(this,match);this.armSelection(match);
 }
 publishDraft(match){
  this.clearTimers(match);
  for(let i=0;i<2;i++){
   const p=match.players[i],q=match.players[1-i],view=match.draft.snapshot(i);
   const event={type:'hand',team:true,...view,...(match.phase==='initiative'?{hand:[],deadline:Date.now()+90000}:{}),selfIndex:i,round:match.round,matchId:match.id,
    playerName:p.name,playerAvatar:p.avatar,opponent:q.name,opponentAvatar:q.avatar,
    score:i===0?match.scores:[...match.scores].reverse(),deckSize:9,durationMs:DRAFT_CHOICE_MS};
   send(p.ws,p.lastHand=event);
  }
  saveMatch(this,match);if(match.phase!=='initiative')this.armDraft(match);
 }
 armDraft(match){
  const side=match.draft.activeSide,p=match.players[side];
  match.selectTimer=setTimeout(()=>{
   if(!this.matches.has(match.id)||match.draft.done)return;
   if(match.draft.expire(Date.now(),secureRandom))this.advanceDraft(match);
  },Math.max(1,match.draft.deadline-Date.now()));
  if(p.isBot)match.botTimer=setTimeout(()=>{
   const hand=match.draft.hand();
   const id=chooseBotCard({hand,remaining:p.deck.filter(c=>!match.draft.used[side].includes(c.id)),points:p.points,style:p.style,score:[0,0]},secureRandom);
   this.play(p,id);
  },Math.max(0,match.draft.deadline-DRAFT_CHOICE_MS-Date.now())+500+Math.floor(secureRandom()*3000));
 }
 advanceDraft(match){
  match.players.forEach((p,i)=>{p.used=[...match.draft.used[i]];});
  if(!match.draft.done){this.publishDraft(match);return;}
  this.clearTimers(match);match.phase='combat';match.players.forEach((p,i)=>{p.teamCards=match.draft.teams[i];p.chosen=p.teamCards[0];});
  this.prepareCombat(match,[]);
 }
 armSelection(match){
  match.selectTimer=setTimeout(()=>{
   if(!this.matches.has(match.id)||match.awaiting)return;
   for(const p of match.players){
    if(p.chosen)continue;
    const options=buildHand(p.deck,p.used);
    if(options.length)this.play(p,options[Math.floor(Math.random()*options.length)].id,true);
   }
  },Math.max(1,match.selectDeadline-Date.now()));
  const bot=match.players.find(p=>p.isBot);
  if(bot&&!bot.chosen&&match.botChoice)match.botTimer=setTimeout(
   ()=>this.play(bot,match.botChoice.id),Math.max(0,match.botChoice.at-Date.now()));

 }
 play(player,id,automatic=false){
  const match=player.match;
  if(match?.team&&match.draft&&!match.draft.done){
   if(match.phase==='initiative')return;
   if(match.draft.pick(match.players.indexOf(player),id,Date.now()))this.advanceDraft(match);
   return;
  }
  if(!match||match.initializing||!this.matches.has(match.id)||match.awaiting||player.chosen)return;
  const card=buildHand(player.deck,player.used).find(c=>c.id===id);
  if(!card){send(player.ws,{type:'error',message:'Card not in your hand'});return}
  player.chosen=card;
  send(player.ws,player.lastLock={type:'locked',card:id,automatic});
  const other=match.players.find(p=>p!==player);
  send(other.ws,{type:'opponent_locked'});
  if(!match.players.every(p=>p.chosen)){saveMatch(this,match);return;}
  this.clearTimers(match);
  const [a,b]=match.players;
  for(const p of [a,b])p.used.push(...buildHand(p.deck,p.used).map(c=>c.id));
  const roundStarter=starterForRound(match.initiative?.starter??0,match.round);
  const blessings=[a.nextBlessing??null,b.nextBlessing??null];
   a.nextBlessing=null;b.nextBlessing=null;
   if(match.protocol===2){this.prepareCombat(match,blessings);return;}
   const result=resolveDuelFromStarter(a.chosen,b.chosen,roundStarter,undefined,blessings);
   this.completeRound(match,result,roundStarter);
 }
 completeRound(match,result,roundStarter){
   const [a,b]=match.players;
   for(const player of [a,b]){
    const divine=OLYMPUS_HEROES[player.chosen?.hero];
    if(divine&&player.chosen.skillId===divine.skillId)player.nextBlessing={skillId:divine.skillId,...divine.blessing};
   }
  const timeline=result.log.map(entry=>({...entry,round:match.round,matchId:match.id}));
  if(result.winner===0)match.scores[0]++;
  if(result.winner===1)match.scores[1]++;
  const event={type:'round_result',protocol:match.protocol,round:match.round,cards:[a.chosen,b.chosen],winner:result.winner,
   log:timeline,startHp:result.startHp,finalHp:result.hp,maxHp:result.maxHp,
   score:match.scores,selfIndex:0,starter:roundStarter};
  match.awaiting=new Set([a.uid,b.uid]);
  send(a.ws,a.lastRound=event);
  send(b.ws,b.lastRound={...event,cards:[b.chosen,a.chosen],winner:result.winner==='draw'?'draw':1-result.winner,
   selfIndex:1,starter:1-roundStarter,score:[...match.scores].reverse()});
  match.readyDeadline=Date.now()+180000;
  this.armRoundReady(match);
  a.chosen=null;b.chosen=null;
  saveMatch(this,match);
  for(const p of match.players)if(p.isBot)this.ready(p);
 }
 armRoundReady(match){
  match.readyTimer=setTimeout(()=>{if(!this.matches.has(match.id)||!match.awaiting)return;
   const late=[...match.awaiting];this.finish(match,'replay_timeout',late.length===1?late[0]:null)
  },Math.max(1,match.readyDeadline-Date.now()));
 }
 syncCombat(player){
  const now=Date.now();
  if(now-(player.lastSync??0)<500)return;
  player.lastSync=now;
  const duel=player.match.combat,side=player.match.players.indexOf(player);
  // Rehydrate current poses without replaying the entire round of effects/audio.
  const snapshot=duel.snapshot(side,duel.engine.serial);
  snapshot.events=snapshot.players.map(p=>p.action).filter(Boolean).sort((a,b)=>a.id-b.id);
  if(snapshot.state==='finished')snapshot.events.push({id:snapshot.lastEventId,type:'finish',winner:snapshot.winner,time:snapshot.time});
  send(player.ws,snapshot);
 }
 combatInput(player,data){
  const match=player.match;if(!match?.combat||match.awaiting)return;
  const side=match.players.indexOf(player);
  const accepted=match.combat.input(side,data,Date.now());
  if(accepted)saveMatch(this,match);
  send(player.ws,{type:'combat_ack',matchId:match.id,round:match.round,seq:data.seq,accepted});
 }
 prepareCombat(match,blessings){
  match.sceneStart=null;match.sceneReady=[];match.combat=null;match.combatLoading=new Set(match.players.filter(p=>!p.isBot).map(p=>p.uid));match.combatBlessings=blessings;
  match.players.forEach((p,i)=>send(p.ws,p.lastPrepare={type:'combat_prepare',protocol:2,syncScene:!!match.team,playerName:p.name,playerAvatar:p.avatar,opponent:match.players[1-i].name,opponentAvatar:match.players[1-i].avatar,phase:match.phase,team:!!match.team,matchId:match.id,round:match.round,selfIndex:i,attempts:match.phase==='initiative'?match.initiative.attempts:match.team?[]:match.round===1?match.initiative.attempts:[],starter:starterForRound(match.initiative.starter,match.round),cards:match.team?match.players.flatMap(q=>q.teamCards||[]):match.players.map(q=>q.chosen)}));
  // Failed asset loads must not charge a loss or award a farming reward.
  match.loadDeadline=Date.now()+90000;saveMatch(this,match);this.armLoading(match);
 }
 armLoading(match){
  match.combatLoadTimer=setTimeout(()=>{if(this.matches.has(match.id)&&match.combatLoading?.size)this.finish(match,'combat_loading_timeout');},Math.max(1,match.loadDeadline-Date.now()));
 }
 sceneReady(player,data){
  const m=player.match;
  if(!m?.team||m.id!==data.matchId||m.round!==data.round||!Number.isFinite(data.sent)||!this.matches.has(m.id))return;
  const now=Date.now();
  if(!m.combatLoading&&!m.combat)return;
  m.sceneReady??=[];
  if(!m.sceneReady.includes(player.uid)){
   m.sceneReady.push(player.uid);
   saveMatch(this,m);
  }
  if(!m.sceneStart&&m.combatLoading&&[...m.combatLoading].every(uid=>m.sceneReady.includes(uid))){
   m.sceneStart=now+1200;
   saveMatch(this,m);
  }
  send(player.ws,{type:'scene_clock',matchId:m.id,round:m.round,sent:data.sent,serverTime:now,startAt:m.sceneStart??(m.combat?now-10000:null)});
 }
 combatReady(player,data){
  const match=player.match;
  if(!match||!this.matches.has(match.id)||match.protocol!==2||data.matchId!==match.id||data.round!==match.round||!match.combatLoading?.has(player.uid))return;
  if(match.sceneReady?.includes(player.uid)&&(!match.sceneStart||Date.now()<match.sceneStart))return;
  match.combatLoading.delete(player.uid);saveMatch(this,match);
  if(match.combatLoading.size===0){clearTimeout(match.combatLoadTimer);match.combatLoadTimer=null;match.combatLoading=null;if(match.phase==='initiative'){match.phase='draft';match.round=1;match.draft.deadline=Date.now()+DRAFT_CHOICE_MS;for(const p of match.players)p.lastPrepare=null;this.publishDraft(match);}else this.startCombat(match,match.combatBlessings);match.combatBlessings=null;}
 }
 startCombat(match,blessings){
  for(const p of match.players)p.combatEventCursor=0;
  const now=Date.now();match.combat=new OnlineDuel({team:!!match.team,matchId:match.id,round:match.round,cards:match.team?match.players.flatMap(p=>p.teamCards):match.players.map(p=>p.chosen),starter:starterForRound(match.initiative.starter,match.round),now,blessings});
  saveMatch(this,match);this.runCombatClock(match);
 }
 runCombatClock(match){
  if(match.players.every(p=>p.isBot||p.graceUntil))return;
  this.tickCombat(match,Date.now());
  if(match.awaiting||!this.matches.has(match.id))return;
  match.combatTimer=setInterval(()=>this.tickCombat(match,Date.now()),100);
 }
 tickCombat(match,now){
   if(!this.matches.has(match.id)||match.awaiting)return;
   match.combat.advance(now);
   for(let i=0;i<2;i++){
    const p=match.players[i];if(p.isBot)match.combat.botAction(i,p.points??0,now);
    send(p.ws,match.combat.snapshot(i,p.combatEventCursor??0));p.combatEventCursor=match.combat.engine.serial;
   }
   if(match.lastJournalSerial!==match.combat.engine.serial || now-(match.lastJournalAt??0)>=5000){
    match.lastJournalSerial=match.combat.engine.serial;match.lastJournalAt=now;saveMatch(this,match);
   }
   if(match.combat.engine.state==='finished'){
    clearInterval(match.combatTimer);match.combatTimer=null;
    const d=match.combat.engine;
    if(match.team){
     match.scores=d.winner==='draw'?[0,0]:d.winner===0?[2,0]:[0,2];
     this.finish(match,'completed');return;
    }
    this.completeRound(match,{winner:d.winner,log:match.combat.roundLog,startHp:d.players.map(p=>p.maxHp),maxHp:d.players.map(p=>p.maxHp),hp:d.players.map(p=>p.hp)},starterForRound(match.initiative?.starter??0,match.round));
   }
 }
 ready(player){
  const match=player.match;
  if(!match||!this.matches.has(match.id)||!match.awaiting)return;
  match.awaiting.delete(player.uid);saveMatch(this,match);
  if(match.awaiting.size===0)this.next(match);
 }
 finish(match,reason,leaverUid=null){
  if(!this.matches.has(match.id))return;
  if(match.initializing){reason='initialization_cancelled';leaverUid=null;}
  match.terminal={reason,leaverUid};saveMatch(this,match);
  clearTimeout(match.recoveryTimer);this.clearTimers(match);this.matches.delete(match.id);
  const winner=leaverUid?match.players.find(p=>p.uid!==leaverUid)?.uid:null;
  const winning=winner||(reason==='completed'&&pickWinner(match.scores)!=='draw'?match.players[pickWinner(match.scores)].uid:null);
  const [a,b]=match.players;
  const job=this.persistResult(match,a,b,winning,reason).then(async persisted=>{
   const ranks=await Promise.all(match.players.map(async p=>{
    if(p.isBot||!persisted)return null;
    try{const row=await this.env.DB.prepare('SELECT delta FROM pvp_ranked_results WHERE match_id=? AND uid=?').bind(match.id,p.uid).first();return row?Math.max(-(p.startPoints??Infinity),Number(row.delta)):0;}catch{return null;}
   }));
   match.players.forEach((p,i)=>{
    p.match=null;p.chosen=null;
    if(this.sockets.get(p.uid)!==p)return;
    const event={type:'finished',matchId:match.id,reason,winner:winning===null?'draw':winning===p.uid?'you':'opponent',
     reward:persisted&&['completed','opponent_disconnected','replay_timeout'].includes(reason)&&winning===p.uid?100:0,
     rankDelta:ranks[i],score:i===0?match.scores:[...match.scores].reverse(),
     ...(match.team&&match.combat?{combat:{...match.combat.snapshot(i),summary:match.combat.summary(),state:'finished',winner:winning===null?'draw':match.players.findIndex(q=>q.uid===winning)}}:{})};
    if(match.protocol===2)this.finishedSessions.set(p.uid,{matchId:match.id,until:Date.now()+30000,event});
    send(p.ws,event);
    this.release(p);
   });
   if(persisted)return removeMatch(this,match);
  });
  if(typeof this.state.waitUntil==='function')this.state.waitUntil(job);
  return job;
 }
 async persistResult(match,a,b,winning,reason){
  for(let attempt=0;attempt<4;attempt++){
   try{
    if(a.isBot||b.isBot){
     const human=a.isBot?b:a,bot=a.isBot?a:b,index=match.players.indexOf(human);
     const forfeited=['opponent_disconnected','replay_timeout'].includes(reason)&&winning===bot.uid&&!match.initializing;
     const outcome=forfeited?'loss':reason!=='completed'?'void':winning===null?'draw':winning===human.uid?'win':'loss';
     await this.env.DB.prepare(`INSERT INTO pvp_bot_history
      (id,uid,bot_id,bot_name,player_score,bot_score,outcome,reason,start_points,completed_at)
      VALUES(?,?,?,?,?,?,?,?,COALESCE((SELECT points FROM pvp_match_starts WHERE match_id=? AND uid=?),?),?) ON CONFLICT(id) DO NOTHING`)
      .bind(match.id,human.uid,bot.uid,bot.name,match.scores[index],match.scores[1-index],outcome,reason,match.id,human.uid,human.startPoints,Date.now()).run();
     return true;
    }
    await this.env.DB.prepare('INSERT INTO pvp_live_history(id,player_a,player_b,score_a,score_b,winner_uid,completed_at,reason) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
     .bind(match.id,a.uid,b.uid,match.scores[0],match.scores[1],winning,Date.now(),reason).run();
    return true;
   }catch(error){
    if(attempt===3){console.error('Unable to persist PvP result',match.id,error);return false}
    await new Promise(resolve=>setTimeout(resolve,100*(attempt+1)));
   }
  }
  return false;
 }
}
