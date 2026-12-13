// Importare una volta. <kardrune-summon><img slot="card" ...></kardrune-summon>
// play() -> effetto visuale; dismiss() -> chiusura; `summon-reveal` e `summon-end` per l'integrazione.
const duration=2350;
const style=`
:host{position:fixed;inset:0;display:block;pointer-events:none;z-index:50;isolation:isolate;--summon-gold:#ffd891;--summon-cyan:#69dcff;--summon-ink:#101d37}
:host([embedded]){position:absolute}
*,*::before,*::after{box-sizing:border-box}[hidden]{display:none!important}
.fx{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;isolation:isolate}
.veil{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,#1e416276,#0b1328d9 65%,#050a16f0);z-index:-1}
.beam{position:absolute;left:50%;top:50%;width:clamp(115px,58%,360px);height:92%;translate:-50% -50%;background:radial-gradient(ellipse at center,#ebce9a9c 0,#429bc188 26%,transparent 67%);transform-origin:center;mix-blend-mode:screen}
.orbit{position:absolute;left:50%;top:50%;width:min(96%,520px);height:auto;max-height:100%;aspect-ratio:1;translate:-50% -50%;overflow:visible;filter:drop-shadow(0 0 6px #58caff7d)}
.orbit .outer{transform-origin:160px 160px}.orbit .inner{transform-origin:160px 160px}
.card{position:relative;width:min(76%,310px,54vh);aspect-ratio:5/7;transform-origin:50% 50%;border-radius:12px;isolation:isolate}
.glass{position:absolute;inset:0;border:1px solid #ffdca2;border-radius:inherit;background:radial-gradient(ellipse at 52% 33%,#213b57,#10192f 76%);box-shadow:0 0 23px #5bcfff72,0 10px 35px #000b,inset 0 0 0 4px #120f26,inset 0 0 0 6px #b179366e;z-index:-1}
.face{position:absolute;inset:9% 3% 7%;border-radius:7px;overflow:hidden;display:grid;place-items:center;color:var(--summon-gold)}
::slotted(img),::slotted(canvas){display:block;width:100%;height:100%;object-fit:contain;max-width:100%;max-height:100%}
.emblem{width:54%;height:51%;opacity:.67}.edge{position:absolute;inset:-7px;overflow:visible;width:calc(100% + 14px);height:calc(100% + 14px);filter:drop-shadow(0 0 3px #e4a3469c);pointer-events:none}
.flash{position:absolute;left:50%;top:50%;width:min(88%,480px);aspect-ratio:1;translate:-50% -50%;background:radial-gradient(circle,#fff7dcdb 0,#fae5ae96 15%,#8ddcff43 38%,transparent 64%);mix-blend-mode:screen;z-index:2;pointer-events:none}
.spark{position:absolute;top:50%;left:50%;width:var(--sz);height:var(--sz);border-radius:2px;background:var(--tone);box-shadow:0 0 8px var(--tone);rotate:45deg;opacity:0;z-index:2}
.fx.in .veil{animation:veil .85s both}.fx.in .beam{animation:beam 1.1s .09s both}.fx.in .orbit{animation:orbit 1.28s both}.fx.in .outer{animation:turn 1.48s ease-out both}.fx.in .inner{animation:turn2 1.35s ease-out both}.fx.in .card{animation:card 1.23s .24s cubic-bezier(.19,.73,.23,1) both}.fx.in .flash{animation:flash .57s .77s both}.fx.in .spark{animation:spark .65s var(--delay) ease-out both}.fx.out{animation:leave .27s ease both}
@keyframes veil{from{opacity:0}to{opacity:1}}@keyframes beam{0%{opacity:0;scale:.07 .45}45%{opacity:.98;scale:.51 1.06}100%{opacity:.33;scale:1 1}}
@keyframes orbit{0%{opacity:0;scale:.24}62%{opacity:1;scale:1.02}100%{opacity:.76;scale:1}}@keyframes turn{from{rotate:-62deg}to{rotate:0}}@keyframes turn2{from{rotate:77deg}to{rotate:0}}
@keyframes card{
 0%{opacity:0;transform:translate3d(0,32px,0) rotateY(-90deg) scale(.64)}
 32%{opacity:1;transform:translate3d(0,8px,0) rotateY(-48deg) scale(.88)}
 66%{opacity:1;transform:translate3d(0,-2px,0) rotateY(6deg) scale(1.025)}
 85%,100%{opacity:1;transform:translate3d(0,0,0) rotateY(0deg) scale(1)}
}
.stats{position:absolute;inset:4% 7% auto;display:flex;justify-content:space-between;z-index:3}
.stat{display:grid;place-content:center;text-align:center;width:22%;aspect-ratio:1;border:2px solid #fff0c1;border-radius:50%;box-shadow:0 3px 8px #0009,inset 0 2px 6px #ffffff42;color:white;font:800 clamp(14px,4.6vw,19px)/1.12 system-ui;text-shadow:0 1px 3px #000}
.stat small{font-size:.58em;letter-spacing:.04em}
.skill{position:absolute;bottom:5%;left:10%;width:80%;padding:6px;border-radius:12px;border:1px solid #ffe4ab;background:linear-gradient(#0b152d55,#0b152dc9),var(--tint);box-shadow:0 0 12px var(--tint);text-align:center;overflow-wrap:anywhere;color:white;text-shadow:0 1px 3px #000;font:800 clamp(12px,3.8vw,16px)/1.15 system-ui}
@media(max-height:460px){.stat{font-size:11px}.skill{font-size:10px;padding:3px}}
@keyframes flash{0%,100%{opacity:0;scale:.40}24%{opacity:.84;scale:1}75%{opacity:.18;scale:1.10}}@keyframes spark{0%{opacity:0;transform:translate(0,0) scale(.18)}25%{opacity:.95}100%{opacity:0;transform:translate(var(--x),var(--y)) scale(.3)}}@keyframes leave{to{opacity:0;scale:1.025}}
@media(prefers-reduced-motion:reduce){:host(:not([full-motion])) .fx.in *,:host(:not([full-motion])) .fx.out{animation-duration:1ms!important;animation-delay:0ms!important}:host(:not([full-motion])) .flash,:host(:not([full-motion])) .beam,:host(:not([full-motion])) .spark{display:none!important}}
`;
const ring=`<svg class="orbit" viewBox="0 0 320 320" aria-hidden="true"><g class="outer" fill="none" stroke="var(--summon-gold)"><circle cx="160" cy="160" r="144" opacity=".57"/><circle cx="160" cy="160" r="132" stroke-width="1.5"/><path d="M160 31 271 96v128l-111 65-111-65V96Z" opacity=".46"/>${Array.from({length:12},(_,i)=>`<path transform="rotate(${30*i} 160 160)" d="M160 8v15m-5-8 5 7 5-7" opacity=".8"/>`).join('')}</g><g class="inner" fill="none" stroke="var(--summon-cyan)"><circle cx="160" cy="160" r="116" opacity=".86" stroke-dasharray="4 6"/><circle cx="160" cy="160" r="102" opacity=".27"/><path d="m160 52 108 108-108 108L52 160Z" opacity=".35"/>${Array.from({length:6},(_,i)=>`<path transform="rotate(${60*i} 160 160)" d="m160 38 4 5-4 5-4-5z" fill="#abe8ff" opacity=".9"/>`).join('')}</g></svg>`;
const edge=`<svg viewBox="0 0 130 180" preserveAspectRatio="none" class="edge" aria-hidden="true"><g fill="none" stroke="var(--summon-gold)" stroke-width="1.1" vector-effect="non-scaling-stroke"><path d="M14 9H53l12-7 12 7h39l4 10v53l6 17-6 18v51l-4 12H77l-12 8-12-8H14l-5-12v-51L3 90l6-18V19Z"/><path d="m10 26 14-15m96 15-14-15M10 154l14 15m96-15-14 15M16 29v122m98-122v122" opacity=".62"/><path fill="#18334e" d="m65 1 4 9-4 6-4-6zm0 162 4 6-4 9-4-9zM3 90l6-7 5 7-5 7zm124 0-6-7-5 7 5 7z"/></g></svg>`;
const empty=`<svg class="emblem" viewBox="0 0 100 110" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="50" cy="55" r="32" opacity=".43"/><path d="m50 17 27 38-27 38-27-38Z" stroke-width="1.25"/><path d="m50 34 15 21-15 21-15-21Zm0-8v58M19 55h62" opacity=".66"/><path d="M50 8v5m0 84v5M7 55h6m74 0h6" opacity=".5"/></g></svg>`;
export class KardRuneSummon extends HTMLElement {
 constructor(){super();const s=this.attachShadow({mode:'open'});s.innerHTML=`<style>${style}</style><div class="fx" hidden aria-hidden="true"><div class="veil"></div><div class="beam"></div>${ring}<div class="card"><div class="glass"></div><div class="face"><slot name="card">${empty}</slot></div>${edge}</div><div class="flash"></div>${Array.from({length:20},(_,i)=>{const t=i*2.39996,r=56+(i%6)*19;return `<i class="spark" style="--x:${Math.round(r*Math.cos(t))}px;--y:${Math.round(r*1.20*Math.sin(t))}px;--sz:${2+i%4}px;--tone:var(--summon-${i%3?'gold':'cyan'});--delay:${(.77+.028*(i%5)).toFixed(3)}s"></i>`}).join('')}</div>`;this.fx=s.querySelector('.fx');}
 connectedCallback(){
  if(!this.hasAttribute('data-art')||this.querySelector('img'))return;
  const image=new Image();
  image.slot='card';image.alt='';
  image.src=this.getAttribute('data-art');
  this.append(image);
  const card=this.fx.querySelector('.card');
  const stats=document.createElement('div');
  stats.className='stats';
  const {attack,crit,hp,skill,tint}=this.dataset;
  if(attack&&crit&&hp){
   for(const [label,value,color] of [['ATK',attack,'#bf2742'],['CRIT',crit+'%','#8842bb'],['HP',hp,'#1668ad']]){
    const stat=document.createElement('div'),caption=document.createElement('small');
    stat.className='stat';caption.textContent=label;
    stat.style.background='linear-gradient('+color+',#101a32)';
    stat.append(caption,value);stats.append(stat);
   }
   card.append(stats);
  }
  if(skill){
   const badge=document.createElement('div');
   badge.className='skill';badge.textContent=skill;
   badge.style.setProperty('--tint',tint||'#59759b');card.append(badge);
  }
  image.decode().then(()=>{
   if(this.isConnected)requestAnimationFrame(()=>{if(this.isConnected)this.play();});
  }).catch(()=>this.dispatchEvent(new Event('summon-end')));
 }
 cancelTimers(){for(const id of this.timers??[])clearTimeout(id);this.timers=[];}
 play({hold=true}={}){this.cancelTimers();const reduced=!this.hasAttribute('full-motion')&&matchMedia('(prefers-reduced-motion:reduce)').matches;this.fx.hidden=false;this.fx.classList.remove('in','out');void this.fx.offsetWidth;this.fx.classList.add('in');this.timers.push(setTimeout(()=>this.dispatchEvent(new CustomEvent('summon-reveal',{bubbles:true,composed:true})),reduced?0:850));this.timers.push(setTimeout(()=>{this.dispatchEvent(new CustomEvent('summon-end',{bubbles:true,composed:true}));if(!hold)this.dismiss();},reduced?40:duration));}
 dismiss({instant=false}={}){this.cancelTimers();if(this.fx.hidden)return;const close=()=>{this.fx.hidden=true;this.fx.classList.remove('in','out');};if(instant||matchMedia('(prefers-reduced-motion:reduce)').matches){close();return;}this.fx.classList.add('out');this.timers.push(setTimeout(close,280));}
 disconnectedCallback(){this.cancelTimers();}
}
if(!customElements.get('kardrune-summon'))customElements.define('kardrune-summon',KardRuneSummon);
