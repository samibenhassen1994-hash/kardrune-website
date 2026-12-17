// Overlay grafico senza dipendenze. Nessun contenuto o gestione del bottino.
// Slots facoltativi: title, item-1, item-2, item-3, footer. Il gioco decide cosa mostrare.
const css=`
:host([victory]) .stage{align-items:end;padding-bottom:5%}
:host([victory]) .veil{background:linear-gradient(transparent 35%,#051126ac 88%)}
:host([victory]) .insignia{top:29%;width:min(92%,42vh)}
:host([victory]) .panel{padding:34px 12px 14px}
:host([victory]) .crest{width:64px;height:64px;top:-35px}
:host([victory]) .item{min-height:60px;padding:7px 3px}
:host([victory]) .divider{margin-bottom:8px}
:host([victory]) .close{display:none}
@media(max-height:500px){:host([victory]) .stage{justify-items:end;align-items:center;padding:6px}
:host([victory]) .panel{width:54%}:host([victory]) .insignia{left:22%;top:52%}}

:host{--gold:#f8cd82;--cream:#fff2c6;--accent:#f4b858;--panel:#251b26;--muted:#96784e;display:block;position:fixed;inset:0;pointer-events:none;z-index:40;isolation:isolate;color:var(--cream);font:600 15px/1.36 system-ui,sans-serif;contain:layout style}
:host([embedded]){position:absolute}
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
.stage{position:absolute;inset:0;display:grid;place-items:center;padding:clamp(10px,3vw,30px);isolation:isolate;overflow:hidden}
.veil{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 47%,#eeb35b24 0%,#27172a5c 40%,#0509129e 81%);opacity:.87;z-index:-2}
.insignia{position:absolute;top:50%;left:50%;width:clamp(210px,54%,560px);aspect-ratio:1;translate:-50% -59%;opacity:.65;overflow:visible;z-index:-1;filter:drop-shadow(0 0 11px #e58c3c85)}
.close{position:absolute;right:9px;top:8px;width:44px;height:44px;z-index:5;pointer-events:auto;color:var(--gold);background:transparent;border:none;font:28px/1 system-ui;cursor:pointer}.panel{width:min(100%,490px);position:relative;margin-top:38px;text-align:center;padding:clamp(46px,7%,53px) clamp(12px,5%,29px) clamp(23px,5%,34px);background:radial-gradient(ellipse at 50% -10%,#625033 0%,#332632 38%,#211923 75%);border:1px solid #b58c52;border-radius:14px;box-shadow:inset 0 0 0 3px #1b131e,inset 0 0 0 4px #9f72436b,0 12px 50px #000a,0 0 38px #edab3c30;isolation:isolate}
.panel::after{content:'';position:absolute;inset:9px;border:1px solid #c2975c35;border-radius:8px;pointer-events:none}
.tip{width:22px;height:22px;position:absolute;z-index:1;border:1px solid #c89455;rotate:45deg;background:linear-gradient(135deg,#4c3530,#291f28 55%,#5e4430);box-shadow:inset 0 0 0 3px #1c1720;pointer-events:none}.tl{top:-4px;left:-4px}.tr{top:-4px;right:-4px}.bl{bottom:-4px;left:-4px}.br{bottom:-4px;right:-4px}
.crest{position:absolute;width:86px;height:86px;left:50%;top:-46px;translate:-50% 0;overflow:visible;filter:drop-shadow(0 0 15px #ffc96b87);z-index:3}
.title{min-height:20px;display:grid;place-items:center;margin-bottom:9px;font:700 clamp(17px,3.5vw,24px)/1.1 Georgia,serif;letter-spacing:.055em;overflow-wrap:anywhere}
.divider{height:1px;width:78%;margin:0 auto 17px;background:linear-gradient(90deg,transparent,#ba9156 38%,#ffdb99 50%,#ba9156 62%,transparent);position:relative}.divider::after{content:'';width:7px;height:7px;border:1px solid #f1c679;background:#221722;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(45deg)}
.items{display:grid;grid-template-columns:repeat(var(--slots,3),minmax(0,1fr));gap:clamp(7px,2.5vw,16px);align-items:stretch}
.item{min-width:0;min-height:82px;display:grid;place-items:center;position:relative;padding:10px 7px;border:1px solid #9f764e;border-radius:9px;background:radial-gradient(ellipse at 50% 10%,#52364880,#1a1421 78%);box-shadow:inset 0 0 11px #0004,0 4px 12px #0004;overflow:hidden}
.item::before{content:'';position:absolute;inset:4px;border:1px solid #a47c4d50;border-radius:6px;pointer-events:none}
.item::after{content:'';position:absolute;width:5px;height:5px;bottom:3px;left:calc(50% - 2px);rotate:45deg;background:#e6b274;pointer-events:none}
.placeholder{width:28px;height:28px;border:1px solid #a27c4b65;transform:rotate(45deg);position:relative}.placeholder::after{content:'';position:absolute;inset:6px;border:1px solid #a27c4b4f}.footer{margin-top:11px}
slot{min-width:0;max-width:100%;overflow-wrap:anywhere}::slotted(img){max-width:100%;max-height:52px;object-fit:contain}
.spark{position:absolute;left:50%;top:50%;width:var(--size,5px);height:var(--size,5px);background:var(--gold);rotate:45deg;box-shadow:0 0 11px #ffc672;opacity:0;z-index:4}
.stage.visible .veil{animation:veil .7s ease both}.stage.visible .insignia{animation:seal .82s cubic-bezier(.18,.74,.2,1) both}.stage.visible .crest{animation:crest .82s .16s cubic-bezier(.16,.78,.24,1) both}.stage.visible .item{animation:item .47s var(--delay) cubic-bezier(.16,.7,.32,1) both}.stage.visible .spark{animation:burst .82s var(--start) ease-out both}
.stage.leaving{animation:out .28s ease both}
@keyframes veil{from{opacity:0}to{opacity:.87}}@keyframes seal{0%{opacity:0;scale:.55;rotate:-22deg}65%{opacity:.84}100%{opacity:.65;scale:1;rotate:0}}
@keyframes crest{0%{opacity:0;scale:.6;rotate:-18deg}75%{opacity:1;scale:1.04}100%{opacity:1;scale:1;rotate:0}}
@keyframes item{0%{opacity:0;transform:translateY(13px) scale(.94);box-shadow:inset 0 0 18px #f6b04e6f}100%{opacity:1;transform:none}}
@keyframes burst{0%{opacity:0;transform:translate(0,8px) scale(.15)}30%{opacity:.9}100%{opacity:0;transform:translate(var(--x),var(--y)) scale(.55)}}@keyframes out{to{opacity:0;transform:translateY(7px)}}
:host([compact-chest]) .stage{align-items:start;padding-top:clamp(100px,25dvh,176px)}
:host([compact-chest]) :is(.veil,.insignia,.crest,.tip,.divider,.spark){display:none}
:host([compact-chest]) .panel::after,:host([compact-chest]) .item::before,:host([compact-chest]) .item::after{display:none}
:host([compact-chest]) .panel{width:min(100%,290px);margin:0;padding:9px 10px 8px;border-radius:12px;background:linear-gradient(155deg,#362a2ae8,#151523d9);box-shadow:0 3px 14px #0007}
:host([compact-chest]) .title{min-height:0;margin:0 28px 6px;font-size:15px;letter-spacing:.02em}
:host([compact-chest]) .close{top:0;right:0;font-size:22px;line-height:1;text-align:right;padding:0 10px 14px 0}
:host([compact-chest]) .close:focus-visible{outline:2px solid currentColor;outline-offset:-3px;border-radius:10px}
:host([compact-chest]) .items{gap:5px}
:host([compact-chest]) .item{min-height:35px;padding:3px;border-radius:6px;border-color:#9f764e88;background:#100b1660;box-shadow:none}
:host([compact-chest]) .stage.visible .item{animation-duration:.20s;animation-delay:0s}
:host([compact-chest]) ::slotted([slot^='item-']){display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:3px;font-size:11px}
:host([compact-chest]) .footer{font-size:11px;margin-top:5px}
@media (orientation:landscape) and (max-height:500px){
 :host([compact-chest]) .stage{align-items:center;justify-items:end;padding:10px max(10px,env(safe-area-inset-right)) 0 10px}
 :host([compact-chest]) .panel{width:min(43%,290px)}
}
:host([reduced-motion]) .stage.visible *,:host([reduced-motion]) .stage.leaving{animation-duration:.001s!important;animation-delay:0s!important}
`;
const seal=`<svg class="insignia" viewBox="0 0 400 400" aria-hidden="true"><defs><linearGradient id="ray" x2="1" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#f9dba0"/><stop offset="1" stop-color="#986443"/></linearGradient></defs><g fill="none" stroke="url(#ray)"><circle cx="200" cy="200" r="146" stroke-width="1.5"/><circle cx="200" cy="200" r="127" stroke-width="1" stroke-dasharray="4 9"/><circle cx="200" cy="200" r="108" opacity=".43"/><path d="M200 31 347 116v168L200 369 53 284V116Z" opacity=".52"/>${Array.from({length:12},(_,i)=>`<path transform="rotate(${30*i} 200 200)" d="M200 37v17m-5-6 5 6 5-6 M197 66h6" stroke-width="1.35"/>`).join('')}</g></svg>`;
const crest=`<svg class="crest" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="gem" x2=".95" y2="1"><stop stop-color="#ffe9a1"/><stop offset=".57" stop-color="#df9b49"/><stop offset="1" stop-color="#784254"/></linearGradient></defs><path d="M50 7 85 29v42L50 93 15 71V29Z" fill="#2a2029" stroke="#f0c67c" stroke-width="1.3"/><path d="M50 15 77 33v34L50 85 23 67V33Z" fill="none" stroke="#91693d"/><path d="m50 22 24 28-24 28-24-28Z" fill="url(#gem)" stroke="#ffe3aa" stroke-width="1.3"/><path d="m50 22 0 56m-24-28 24 4 24-4" fill="none" stroke="#fff0bd" opacity=".74"/><path d="m50 27-20 23 20 4Z" fill="#ffe2a4" opacity=".63"/><path d="M4 50h14m64 0h14m-46-46v8m0 76v8" stroke="#f5cf87" stroke-width="1.25"/></svg>`;
export class KardRuneRewardsOverlay extends HTMLElement {
 constructor(){super();this.attachShadow({mode:'open'});this.shadowRoot.innerHTML=`<style>${css}</style><div class="stage" hidden>${seal}<div class="veil"></div><div class="panel" role="region" aria-label="Riquadro ricompense">${crest}<i class="tip tl"></i><i class="tip tr"></i><i class="tip bl"></i><i class="tip br"></i><button class="close" type="button">×</button><div class="title"><slot name="title"></slot></div><div class="divider" aria-hidden="true"></div><div class="items">${[1,2,3,4].map((n)=>`<div class="item" style="--delay:${.44+.12*(n-1)}s"><slot name="item-${n}"><span class="placeholder" aria-hidden="true"></span></slot></div>`).join('')}</div><div class="footer"><slot name="footer"></slot></div></div>${Array.from({length:18},(_,i)=>{let a=i*2.39996,r=58+(i%5)*18;return `<span aria-hidden="true" class="spark" style="--x:${Math.round(Math.cos(a)*r*1.36)}px;--y:${Math.round(Math.sin(a)*r-26)}px;--size:${3+(i%3)}px;--start:${(.20+(i%5)*.045).toFixed(3)}s"></span>`}).join('')}</div>`;this.stage=this.shadowRoot.querySelector('.stage');this.items=[...this.shadowRoot.querySelectorAll('.item')];}
 show({slots=3}={}){clearTimeout(this.fade);const n=Math.max(1,Math.min(this.items.length,Math.trunc(Number(slots))||3));this.stage.style.setProperty('--slots',n);this.items.forEach((e,i)=>e.hidden=i>=n);this.stage.hidden=false;
  this.stage.classList.remove('visible','leaving');
  cancelAnimationFrame(this.frame);
  const panel=this.stage.querySelector('.panel');
  const reduced=this.hasAttribute('reduced-motion');
  const compact=this.hasAttribute('compact-chest');
  const distance=compact?10:Math.min(300,Math.max(120,this.clientHeight*.34));
  const duration=compact?220:760;
  function paint(t){
   const remaining=(1-t)**3;
   panel.style.transform=t===1?'none':'translate3d(0,'+(remaining*distance)+'px,0) scale('+(1-(compact ? .025 : .12)*remaining)+')';
   panel.style.opacity=String(Math.min(1,t*3));
  }
  paint(reduced?1:0);
  if(reduced){this.stage.classList.add('visible');return;}
  // Present the hidden starting pose before advancing, even after a slow frame.
  let previous,elapsed=0;
  const enter=now=>{
   if(previous===undefined)this.stage.classList.add('visible');
   else elapsed+=Math.min(50,now-previous);
   previous=now;
   paint(Math.min(1,elapsed/duration));
   if(elapsed<duration)this.frame=requestAnimationFrame(enter);
  };
  this.frame=requestAnimationFrame(enter);
 }
 hide({instant=false}={}){cancelAnimationFrame(this.frame);clearTimeout(this.fade);if(this.stage.hidden)return;const done=()=>{this.stage.hidden=true;this.stage.classList.remove('visible','leaving');};if(instant||this.hasAttribute('reduced-motion')){done();return;}this.stage.classList.add('leaving');this.fade=setTimeout(done,290);}
 disconnectedCallback(){cancelAnimationFrame(this.frame);clearTimeout(this.fade);}
}
if(!customElements.get('kardrune-rewards'))customElements.define('kardrune-rewards',KardRuneRewardsOverlay);
