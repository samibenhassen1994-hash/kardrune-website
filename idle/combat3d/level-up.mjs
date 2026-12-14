// KardRune · overlay Level Up, senza dipendenze.
// Uso: import './level-up.mjs'; poi overlay.show({level: 2}) e overlay.hide().
// Facoltativo: <span slot="title">...</span> e <span slot="footer">...</span>.
const css = `
:host{--gold:#f8cd82;--cream:#fff2c6;--accent:#f4b858;display:block;position:fixed;inset:0;pointer-events:none;z-index:40;isolation:isolate;color:var(--cream);font:600 15px/1.36 system-ui,sans-serif;contain:layout style}
:host([embedded]){position:absolute}
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
.stage{position:absolute;inset:0;display:grid;place-items:center;padding:20px;isolation:isolate;overflow:hidden}
.veil{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 46%,#eeb35b24 0%,#27172a5c 40%,#0509129e 81%);opacity:.87;z-index:-3}
.halo{position:absolute;top:50%;left:50%;width:min(78%,560px,75vh);aspect-ratio:1;translate:-50% -54%;border-radius:50%;background:radial-gradient(circle,#ffdc8f45 0%,#e5a24c22 30%,#ce87480b 56%,transparent 72%);z-index:-2}
.seal{position:absolute;top:50%;left:50%;width:min(79%,560px,75vh);aspect-ratio:1;translate:-50% -54%;overflow:visible;opacity:.75;z-index:-1;filter:drop-shadow(0 0 11px #e58c3c85)}
.panel{position:relative;width:min(100%,400px);margin-top:35px;text-align:center;padding:clamp(36px,6%,48px) 26px clamp(23px,4%,31px);background:radial-gradient(ellipse at 50% -10%,#625033 0%,#332632 38%,#211923 75%);border:1px solid #b58c52;border-radius:14px;box-shadow:inset 0 0 0 3px #1b131e,inset 0 0 0 4px #9f72436b,0 12px 50px #000a,0 0 38px #edab3c30;isolation:isolate}
.panel::after{content:'';position:absolute;inset:9px;border:1px solid #c2975c35;border-radius:8px;pointer-events:none}
.tip{width:20px;height:20px;position:absolute;border:1px solid #c89455;rotate:45deg;background:linear-gradient(135deg,#4c3530,#291f28 55%,#5e4430);box-shadow:inset 0 0 0 3px #1c1720}.tl{top:-4px;left:-4px}.tr{top:-4px;right:-4px}.bl{bottom:-4px;left:-4px}.br{bottom:-4px;right:-4px}
.crest{position:absolute;width:86px;height:86px;left:50%;top:-46px;translate:-50% 0;overflow:visible;filter:drop-shadow(0 0 15px #ffc96b87);z-index:3}
.eyebrow{color:#d1a76d;letter-spacing:.27em;font-size:.65rem;font-weight:750;text-transform:uppercase;margin:0 0 6px}
.title{font:700 clamp(23px,4.6vw,34px)/1.05 Georgia,serif;letter-spacing:.055em;color:#fff1c9;text-shadow:0 0 20px #ffc56a68;overflow-wrap:anywhere}
.divider{height:1px;width:80%;margin:14px auto;background:linear-gradient(90deg,transparent,#ba9156 38%,#ffdb99 50%,#ba9156 62%,transparent);position:relative}.divider::after{content:'';width:7px;height:7px;border:1px solid #f1c679;background:#221722;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(45deg)}
.level{display:flex;justify-content:center;align-items:baseline;gap:10px;color:#e8c18a;min-height:53px}.level-label{font-size:.72rem;letter-spacing:.2em;text-transform:uppercase}.number{font:700 clamp(38px,7vw,52px)/1 Georgia,serif;color:#ffe6a8;text-shadow:0 0 20px #f9b95a78;font-variant-numeric:tabular-nums}.footer{margin-top:10px;font-size:.83rem;color:#dbc3a2;overflow-wrap:anywhere}.footer:empty{display:none}slot{min-width:0;max-width:100%;overflow-wrap:anywhere}
.spark{position:absolute;left:50%;top:50%;width:var(--size);height:var(--size);background:var(--gold);rotate:45deg;box-shadow:0 0 11px #ffc672;opacity:0;z-index:4}
.stage.visible .veil{animation:veil .7s ease both}.stage.visible .halo{animation:halo 1.4s cubic-bezier(.16,.7,.24,1) both}.stage.visible .seal{animation:seal 1s cubic-bezier(.18,.74,.2,1) both}.stage.visible .panel{animation:panel .7s .18s cubic-bezier(.14,.75,.24,1) both}.stage.visible .crest{animation:crest .85s .18s cubic-bezier(.16,.78,.24,1) both}.stage.visible .level{animation:level .6s .55s cubic-bezier(.16,.75,.24,1) both}.stage.visible .spark{animation:burst 1.05s var(--start) ease-out both}.stage.leaving{animation:out .28s ease both}
@keyframes veil{from{opacity:0}to{opacity:.87}}@keyframes halo{0%{opacity:0;scale:.45}32%{opacity:1;scale:1.05}100%{opacity:.7;scale:1}}
@keyframes seal{0%{opacity:0;scale:.55;rotate:-22deg}65%{opacity:.9}100%{opacity:.75;scale:1;rotate:0}}
@keyframes panel{0%{opacity:0;transform:translateY(19px) scale(.91)}75%{opacity:1;transform:translateY(-2px) scale(1.012)}100%{opacity:1;transform:none}}
@keyframes crest{0%{opacity:0;scale:.6;rotate:-18deg}75%{opacity:1;scale:1.04}100%{opacity:1;scale:1;rotate:0}}
@keyframes level{0%{opacity:0;transform:translateY(10px) scale(.92);filter:brightness(1.7)}100%{opacity:1;transform:none;filter:none}}
@keyframes burst{0%{opacity:0;transform:translate(0,8px) scale(.15)}25%{opacity:.95}100%{opacity:0;transform:translate(var(--x),var(--y)) scale(.55)}}@keyframes out{to{opacity:0;transform:translateY(7px)}}
@media(max-width:420px){.stage{padding:16px}.panel{padding-left:18px;padding-right:18px}.seal,.halo{width:min(100%,75vh)}}
:host{inset:clamp(72px,16dvh,150px) auto auto 50%;translate:-50% 0;width:min(56vw,220px);height:124px;z-index:6}
.stage{padding:0}.veil,.divider,.eyebrow{display:none}
.halo,.seal{width:128px}.crest{width:40px;height:40px;top:-23px}
.panel{padding:15px 9px 10px;margin-top:12px;width:92%;border-radius:16px;background:linear-gradient(145deg,#bdeafaad,#30516bc9 42%,#655571b8);box-shadow:inset 0 1px #fff8,0 3px 12px #20304a35}
.panel::after{inset:4px}.tip{width:8px;height:8px}
.title{font-size:13px}.level{min-height:20px;gap:6px}.number{font-size:21px}
.footer{margin-top:2px;color:white;font-size:12px}.panel{text-shadow:0 1px 3px #162535}
.stage.visible .level{animation-delay:.15s}.stage.visible .panel{animation-duration:.36s;animation-delay:0s}
@media(max-height:460px){:host{top:0;scale:.78;transform-origin:top}}
@media(prefers-reduced-motion:reduce){.stage.visible *,.stage.leaving{animation-duration:.001s!important;animation-delay:0s!important}}
`;
const seal = `<svg class="seal" viewBox="0 0 400 400" aria-hidden="true"><defs><linearGradient id="ray" x2="1" y2="1"><stop stop-color="#f9dba0"/><stop offset="1" stop-color="#986443"/></linearGradient></defs><g fill="none" stroke="url(#ray)"><circle cx="200" cy="200" r="146" stroke-width="1.5"/><circle cx="200" cy="200" r="127" stroke-width="1" stroke-dasharray="4 9"/><circle cx="200" cy="200" r="108" opacity=".43"/><path d="M200 31 347 116v168L200 369 53 284V116Z" opacity=".52"/>${Array.from({length:12},(_,i)=>`<path transform="rotate(${30*i} 200 200)" d="M200 37v17m-5-6 5 6 5-6 M197 66h6" stroke-width="1.35"/>`).join('')}</g></svg>`;
const crest = `<svg class="crest" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="gem" x2=".95" y2="1"><stop stop-color="#ffe9a1"/><stop offset=".57" stop-color="#df9b49"/><stop offset="1" stop-color="#784254"/></linearGradient></defs><path d="M50 7 85 29v42L50 93 15 71V29Z" fill="#2a2029" stroke="#f0c67c" stroke-width="1.3"/><path d="M50 15 77 33v34L50 85 23 67V33Z" fill="none" stroke="#91693d"/><path d="m50 22 24 28-24 28-24-28Z" fill="url(#gem)" stroke="#ffe3aa" stroke-width="1.3"/><path d="m50 22 0 56m-24-28 24 4 24-4" fill="none" stroke="#fff0bd" opacity=".74"/><path d="m50 27-20 23 20 4Z" fill="#ffe2a4" opacity=".63"/><path d="M4 50h14m64 0h14m-46-46v8m0 76v8" stroke="#f5cf87" stroke-width="1.25"/></svg>`;
export class KardRuneLevelUp extends HTMLElement {
  constructor(){
    super();
    this.attachShadow({mode:'open'});
    this.shadowRoot.innerHTML=`<style>${css}</style><div class="stage" hidden>${seal}<div class="veil"></div><div class="halo"></div><div class="panel" role="status" aria-live="polite">${crest}<i class="tip tl"></i><i class="tip tr"></i><i class="tip bl"></i><i class="tip br"></i><div class="eyebrow">KardRune</div><div class="title"><slot name="title">LEVEL UP</slot></div><div class="divider" aria-hidden="true"></div><div class="level" hidden><span class="level-label">Livello</span><span class="number"></span></div><div class="footer"><slot name="footer"></slot></div></div>${Array.from({length:10},(_,i)=>{const a=i*2.39996,r=65+(i%5)*18;return `<span aria-hidden="true" class="spark" style="--x:${Math.round(Math.cos(a)*r*1.45)}px;--y:${Math.round(Math.sin(a)*r-24)}px;--size:${3+(i%3)}px;--start:${(.22+(i%5)*.05).toFixed(3)}s"></span>`}).join('')}</div>`;
    this.stage=this.shadowRoot.querySelector('.stage');
    this.level=this.shadowRoot.querySelector('.level');
    this.number=this.shadowRoot.querySelector('.number');
  }
  show({level}={}){
    clearTimeout(this.fade);
    const hasLevel=level!==undefined && level!==null && String(level).trim()!=='';
    this.number.textContent=hasLevel ? String(level) : '';
    this.level.hidden=!hasLevel;
    this.stage.hidden=false;
    this.stage.classList.remove('visible','leaving');
    void this.stage.offsetWidth;
    this.stage.classList.add('visible');
  }
  hide({instant=false}={}){
    clearTimeout(this.fade);
    if(this.stage.hidden)return;
    const done=()=>{this.stage.hidden=true;this.stage.classList.remove('visible','leaving');};
    if(instant||matchMedia('(prefers-reduced-motion: reduce)').matches){done();return;}
    this.stage.classList.add('leaving');
    this.fade=setTimeout(done,290);
  }
  disconnectedCallback(){clearTimeout(this.fade);}
}
if(!customElements.get('kardrune-level-up'))customElements.define('kardrune-level-up',KardRuneLevelUp);
