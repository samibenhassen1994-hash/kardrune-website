// Match all three tracks to -28.7 LUFS before applying the profile volume.
export const musicMix={a:.176,b:.137,battle:.105};
export function adventureAudio(){
 let cast,impact,swing,won=false;
 const arena=new Map(),cues=new Set();
 function configure(registry,presentation,isMage){
  cast=presentation?.castSound||'wind_cast';
  impact=presentation?.impactSound||'wind_impact';
  swing=isMage?'wind_cast':'sword_swing_02';
  for(const a of registry.catalog.audio)if(a.bundled)arena.set(a.id,a.url);
  for(const cue of [cast,impact,swing,'sword_swing_02','punch_01','sword_hit_shield_01'])cues.add(cue);
  start();
 }
 let prepared=false,skillHit=null,lastHurt=-Infinity,lastSwing=-Infinity;
 const voices=new Set();
 const music=new Audio();
 music.preload='none';
 music.setAttribute('playsinline','');
 let battle=false,requested=false,lastFight=-Infinity,transition;
 let ctx,gain,track=0,stopped=false,lastVoice=-Infinity;
 const buffers=new Map(),tracking=new Set();
 const level=(key,fallback)=>{
  try{
   if(localStorage.getItem('idle-audio-v1-'+key)==='false')return 0;
   const n=Number(localStorage.getItem('idle-audio-v1-'+key+'Volume')??fallback);
   return Number.isFinite(n)?Math.min(1,Math.max(0,n)):fallback;
  }catch{return fallback;}
 };
 async function decode(path){
  const response=await fetch(new URL(path,import.meta.url));
  if(!response.ok)throw Error(path);
  return ctx.decodeAudioData(await response.arrayBuffer());
 }
 function load(name){
  if(!buffers.has(name)){
   const path=arena.get(name)||'./'+name+'.mp3';
   const task=decode(path).catch(error=>{
    if(!path.endsWith('.ogg'))throw error;
    return decode(path.slice(0,-4)+'.wav');
   });
   buffers.set(name,task.catch(()=>{buffers.delete(name);}));
  }
  return buffers.get(name);
 }
 function start(){
  if(stopped||document.hidden)return;
  try{
   if(!ctx){
    ctx=new AudioContext();
    gain=ctx.createGain();gain.gain.value=0;
    ctx.createMediaElementSource(music).connect(gain).connect(ctx.destination);
   }
   if(ctx.state!=='running')ctx.resume().catch(()=>{});
   if(level('sfx',.7)&&cues.size&&!prepared){
    prepared=true;load('goblin-spotted');
    for(const cue of cues)load(cue);
   }
   // Keep perceived loudness constant across exploration and fights.
   const volume=level('music',.35)*(won ? .18 : battle ? musicMix.battle : track ? musicMix.b : musicMix.a);
   if(!transition)gain.gain.setTargetAtTime(volume,ctx.currentTime,.12);
   if(!volume){music.pause();return;}
   if(!music.src)music.src=new URL(won?'../assets/assets/audio/music/fun_moment_story_music.mp3':battle?'./adventure-battle.mp3':track?'./adventure-b.mp3':'./adventure-a.mp3',import.meta.url).href;
   if(music.paused)music.play().catch(()=>{});
  }catch{}
 }
 music.onended=()=>{
  if(!battle)track=1-track;
  music.removeAttribute('src');start();
 };
 function combat(active,now){
  if(active)lastFight=now;
  const next=now-lastFight<2400;
  if(next===requested||!ctx||stopped)return;
  requested=next;
  clearTimeout(transition);
  gain.gain.setTargetAtTime(0,ctx.currentTime,.07);
  transition=setTimeout(()=>{
   transition=null;
   if(battle!==requested){
    battle=requested;
    music.pause();music.removeAttribute('src');
   }
   start();
  },260);
 }
 function visibility(){
  if(document.hidden){music.pause();ctx?.suspend().catch(()=>{});}
  else start();
 }
 const listeners=['pointerdown','pointerup','keydown'];
 for(const name of listeners)addEventListener(name,start,{passive:true});
 document.addEventListener('visibilitychange',visibility);
 function stop(){
  if(stopped)return;
  stopped=true;clearTimeout(transition);
  for(const name of listeners)removeEventListener(name,start);
  document.removeEventListener('visibilitychange',visibility);
  music.onended=null;music.pause();music.removeAttribute('src');music.load();
  ctx?.close().catch(()=>{});buffers.clear();voices.clear();
 }
 addEventListener('pagehide',stop,{once:true});
 function play(name,volume=1,valid=()=>true,length=0,priority=false,rate=1){
  if(!ctx||stopped||!level('sfx',.7))return;
  load(name).then(buffer=>{
   if(!buffer||stopped||ctx.state!=='running'||document.hidden||!valid())return;
   if(length&&voices.size>=(priority?5:3))return;
   const source=ctx.createBufferSource(),mix=ctx.createGain();
   source.buffer=buffer;source.playbackRate.value=rate;mix.gain.value=volume*level('sfx',.7);
   source.connect(mix).connect(ctx.destination);source.start();
  }).catch(()=>{});
 }
 // Trigger only on local events. Peer hit events are visual feedback.
 function cue(name,volume,length,priority=false,rate=1){
  const deadline=performance.now()+180;
  play(name,volume,()=>performance.now()<deadline,length,priority,rate);
 }
 function event(e){
  if(e.ally)return;
  if(e.type==='action'){
   if(e.actor===0&&e.kind==='skill'){
    skillHit={at:e.impactAt,id:e.id};
    cue(cast,.42,.8,true);
   }else if(e.actor===0)cue(swing,.25,.35);
   else if(e.time-lastSwing>.22){
    lastSwing=e.time;cue('sword_swing_02',.12,.28,false,.82);
   }
  }else if(e.type==='damage'&&e.amount>0&&!e.dot&&!e.extra){
   if(e.target===0&&e.time-lastHurt>.12){
    lastHurt=e.time;cue('punch_01',e.critical ? .47:.36,.42,false,.78);
   }else if(e.actor===0&&(!skillHit||skillHit.id!==e.actionId)){
    cue('punch_01',e.critical ? .32:.2,.32);
   }
  }else if(e.type==='block')cue('sword_hit_shield_01',.25,.4);
  else if(e.type==='interrupt'&&skillHit?.id===e.actionId)skillHit=null;
 }
 function tick(time){
  if(skillHit&&time>=skillHit.at){
   if(time-skillHit.at<.3)cue(impact,.48,.95,true);
   skillHit=null;
  }
 }
 function victory(){
  if(stopped||won)return;
  won=true;
  clearTimeout(transition);transition=null;
  music.pause();music.removeAttribute('src');start();
 }
 return {configure,victory,start,stop,combat,play,event,tick,prepareChest(){
  start();
  if(ctx&&level('sfx',.7)){load('chest-open');load('chest-reveal');}
 },observe(i,q,now){
  // Live snapshots mask the local target as null, offline focus is undefined.
  if(q.type!==3)return;
  if(!q.hp||q.state!=='hunt'||q.focus!=null){tracking.delete(i);return;}
  if(tracking.has(i))return;
  tracking.add(i);
  if(now-lastVoice<5000)return;
  lastVoice=now;
  play('goblin-spotted',.58,()=>tracking.has(i));
 }};
}
