// Bounded voices, shared decoded buffers, gain envelopes and a safety compressor.
export function createLabAudio(registry){
 let ctx,master,limiter,shared=false;const buffers=new Map(),voices=new Set();let disposed=false;
 function context(){if(!ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)throw Error('Web Audio non disponibile');try{const candidate=window.parent.kardruneAudioContext;if(candidate&&candidate.state!=='closed'){ctx=candidate;shared=true;}}catch{}ctx??=new C();master=ctx.createGain();master.gain.value=.9;limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-6;limiter.knee.value=6;limiter.ratio.value=12;limiter.attack.value=.003;limiter.release.value=.1;master.connect(limiter);limiter.connect(ctx.destination);}return ctx;}
 async function preload(names){context();await Promise.all([...new Set(names)].map(async name=>{
  if(buffers.has(name))return;const item=registry.catalog.audio.find(s=>s.id===name&&s.bundled);if(!item)throw Error('Suono mancante: '+name);
  let buffer;const paths=[item.url];if(item.url.endsWith('.ogg'))paths.push(item.url.replace('.ogg','.wav'));
  for(const path of paths){try{const response=await fetch(path);if(!response.ok)throw Error(path);buffer=await ctx.decodeAudioData(await response.arrayBuffer());break;}catch(e){if(path===paths.at(-1))throw e;}}
  if(!disposed)buffers.set(name,buffer);
 }));}
 async function unlock(){context();await ctx.resume();}
 const gesture=()=>{unlock().catch(()=>{});};window.addEventListener('pointerdown',gesture,{passive:true});window.addEventListener('keydown',gesture);
 function stop(){for(const v of voices){try{v.stop();}catch{}}voices.clear();}
 function play(cues,volume,{concurrent=false,priority=false}={}){
 if(disposed||!ctx||ctx.state!=='running')return;
 const store=window.localStorage;
 if(store.getItem('idle-audio-v1-sfx')==='false')return;
 const preference=Math.min(1,Math.max(0,Number(store.getItem('idle-audio-v1-sfxVolume')??.7)));
 volume*=preference;
 if(priority&&voices.size>6)stop();
if(!concurrent)stop();const now=ctx.currentTime;const active=cues.filter(c=>buffers.has(c.sound)&&c.length>0);const overlap=Math.max(1,...active.map(c=>active.filter(v=>v.at<=c.at&&v.at+Math.min(v.length,buffers.get(v.sound).duration/(v.rate||1))>c.at).reduce((n,v)=>n+Math.min(.6,Math.max(0,v.gain)),0)));if(!concurrent)master.gain.setValueAtTime(volume*Math.min(1,.85/overlap),now);
 for(const c of cues){const buffer=buffers.get(c.sound);if(!buffer||c.length<=0)continue;if(voices.size>=8)break;
  const source=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();source.buffer=buffer;source.playbackRate.value=c.rate||1;
  filter.type=c.filter||'lowpass';filter.frequency.value=c.frequency||16000;
  const at=now+c.at,length=Math.min(c.length,buffer.duration/source.playbackRate.value),level=Math.min(.6,Math.max(0,c.gain))*(concurrent?volume:1);
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(level,at+.008);gain.gain.setValueAtTime(level,at+Math.max(.009,length-.08));gain.gain.linearRampToValueAtTime(0,at+length);
  source.connect(filter);filter.connect(gain);gain.connect(master);voices.add(source);
  source.onended=()=>{voices.delete(source);source.disconnect();filter.disconnect();gain.disconnect();};source.start(at,c.offset??0);source.stop(at+length+(c.offset?0:.01));
 }
 return now;
 }
 function dispose(){disposed=true;stop();buffers.clear();window.removeEventListener('pointerdown',gesture);window.removeEventListener('keydown',gesture);master?.disconnect();limiter?.disconnect();if(!shared)ctx?.close();}
 return {preload,unlock,play,stop,dispose};
}
