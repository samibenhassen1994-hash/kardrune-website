export function adventureAudio(){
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
 function load(name){
  if(!buffers.has(name))buffers.set(name,fetch(new URL('./'+name+'.mp3',import.meta.url))
   .then(r=>r.arrayBuffer()).then(bytes=>ctx.decodeAudioData(bytes)).catch(()=>{buffers.delete(name);}));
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
   if(level('sfx',.7)&&!buffers.has('goblin-spotted'))load('goblin-spotted');
   // -13.6 and -11.4 LUFS. Compensate 2.2 dB and leave room for cues.
   const volume=level('music',.35)*(battle ? .105 : track ? .233 : .30);
   if(!transition)gain.gain.setTargetAtTime(volume,ctx.currentTime,.12);
   if(!volume){music.pause();return;}
   if(!music.src)music.src=new URL(battle?'./adventure-battle.mp3':track?'./adventure-b.mp3':'./adventure-a.mp3',import.meta.url).href;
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
  ctx?.close().catch(()=>{});buffers.clear();
 }
 addEventListener('pagehide',stop,{once:true});
 function play(name,volume=1,valid=()=>true){
  if(!ctx||stopped||!level('sfx',.7))return;
  load(name).then(buffer=>{
   if(!buffer||stopped||ctx.state!=='running'||document.hidden||!valid())return;
   const source=ctx.createBufferSource(),mix=ctx.createGain();
   source.buffer=buffer;mix.gain.value=volume*level('sfx',.7);
   source.connect(mix).connect(ctx.destination);source.start();
  }).catch(()=>{});
 }
 return {start,stop,combat,play,prepareChest(){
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
