import {adventureLanguage} from './adventure-language.mjs?v=22';
// KardRune · avviso compatto di ingresso in zona, senza dipendenze.
// Importa il modulo, aggiungi <kardrune-zone> e chiama:
//   overlay.show({mode:'pvp'}) oppure overlay.show({mode:'safe'}).
// L'avviso si chiude dopo 3000 ms; duration:0 lo lascia visibile fino a hide().
const css = `
:host{display:block;position:fixed;inset:0;pointer-events:none;z-index:40;isolation:isolate;color:#fff4df;font:600 15px/1.2 system-ui,sans-serif;contain:layout style}
:host([embedded]){position:absolute}
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
.stage{--light:#ffd0c2;--edge:#e89679;--start:#9f3433;--end:#561824;--glow:#e25d4b;position:absolute;inset:0;overflow:hidden;pointer-events:none}
.stage.safe{--light:#d6f7d8;--edge:#a7d7a9;--start:#34895c;--end:#174b36;--glow:#6bd29a}
.notice{position:absolute;top:clamp(16px,5%,32px);left:50%;width:min(288px,calc(100% - 32px));min-height:56px;transform:translateX(-50%);display:flex;align-items:center;gap:11px;padding:7px 20px 7px 9px;border:1px solid var(--edge);border-radius:999px;background:linear-gradient(110deg,var(--start),var(--end));box-shadow:inset 0 0 0 2px #ffedce20,0 5px 16px #0006,0 0 16px color-mix(in srgb,var(--glow) 25%,transparent);isolation:isolate}
.notice::after{content:'';position:absolute;inset:4px;border:1px solid #f7d9a22c;border-radius:999px;pointer-events:none}
.icon{flex:none;width:39px;height:39px;display:grid;place-items:center;border-radius:50%;border:1px solid #f6d19d88;background:#1d192177;box-shadow:inset 0 0 8px #0004,0 0 9px color-mix(in srgb,var(--glow) 30%,transparent)}
.icon svg{width:28px;height:28px;overflow:visible}.symbol{fill:none;stroke:var(--light);stroke-width:3;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 3px var(--glow))}
.copy{min-width:0;display:flex;flex-direction:column;gap:3px;text-align:left}.eyebrow{color:var(--light);font-size:.57rem;letter-spacing:.18em;text-transform:uppercase;font-weight:750}.title{font:700 clamp(15px,3.7vw,18px)/1 Georgia,serif;letter-spacing:.055em;color:#fff5e3;white-space:nowrap}
.accent{margin-left:auto;width:7px;height:7px;flex:none;border:1px solid #f8d69e;transform:rotate(45deg);box-shadow:0 0 5px var(--glow)}
.spark{position:absolute;top:50%;left:50%;width:3px;height:3px;rotate:45deg;background:var(--light);box-shadow:0 0 5px var(--glow);opacity:0;pointer-events:none}
.stage.visible .notice{animation:arrive .62s cubic-bezier(.18,.74,.2,1) both}.stage.visible .icon{animation:crest .74s .1s cubic-bezier(.16,.78,.24,1) both}.stage.visible .spark{animation:burst .72s var(--delay) ease-out both}.stage.leaving .notice{animation:out .25s ease both}
@keyframes arrive{0%{opacity:0;transform:translate(-50%,-10px) scale(.94)}70%{opacity:1;transform:translate(-50%,1px) scale(1.01)}100%{opacity:1;transform:translate(-50%,0) scale(1)}}
@keyframes crest{0%{opacity:.4;scale:.8;rotate:-12deg}100%{opacity:1;scale:1;rotate:0}}
@keyframes burst{0%{opacity:0;transform:translate(0,0) scale(.3)}30%{opacity:.8}100%{opacity:0;transform:translate(var(--x),var(--y)) scale(.5)}}
@keyframes out{to{opacity:0;transform:translate(-50%,-6px) scale(.98)}}
@media(max-width:320px){.notice{gap:8px;padding-right:12px}.eyebrow{letter-spacing:.12em}.title{font-size:15px}}
@media(prefers-reduced-motion:reduce){.stage.visible *,.stage.leaving *{animation-duration:.001s!important;animation-delay:0s!important}}
`;
const icons=`<svg viewBox="0 0 100 100" aria-hidden="true"><g class="symbol pvp-symbol"><path d="M31 27l28 28 6-6-28-28-8-2z M55 53l15 15m-4-17 8 8m-15 8 8 8"/><path d="M69 27 41 55l-6-6 28-28 8-2z M45 53 30 68m4-17-8 8m15 8-8 8"/></g><g class="symbol safe-symbol" hidden><path d="M50 23c-7 5-15 6-21 7v17c0 15 8 24 21 30 13-6 21-15 21-30V30c-6-1-14-2-21-7Z"/><path d="m39 49 8 8 15-17"/></g></svg>`;
export class KardRuneZone extends HTMLElement {
  constructor(){
    super();this.attachShadow({mode:'open'});
    this.shadowRoot.innerHTML=`<style>${css}</style><div class="stage" hidden><div class="notice" role="status" aria-live="polite"><div class="icon">${icons}</div><div class="copy"><div class="eyebrow">Ingresso nella zona</div><div class="title"></div></div><i class="accent" aria-hidden="true"></i>${Array.from({length:8},(_,i)=>{const a=i*Math.PI/4,r=28+(i%2)*8;return `<span aria-hidden="true" class="spark" style="--x:${Math.round(Math.cos(a)*r)}px;--y:${Math.round(Math.sin(a)*r)}px;--delay:${(.12+(i%3)*.04).toFixed(2)}s"></span>`}).join('')}</div></div>`;
    this.stage=this.shadowRoot.querySelector('.stage');this.titleElement=this.shadowRoot.querySelector('.title');this.pvpSymbol=this.shadowRoot.querySelector('.pvp-symbol');this.safeSymbol=this.shadowRoot.querySelector('.safe-symbol');
  }
  show({mode='pvp',duration=3000}={}){
    if(mode!=='pvp'&&mode!=='safe')throw new TypeError("mode deve essere 'pvp' oppure 'safe'");
    clearTimeout(this.fade);clearTimeout(this.dismiss);
    this.stage.hidden=false;this.stage.classList.remove('visible','leaving','safe');this.stage.classList.toggle('safe',mode==='safe');
    const t=adventureLanguage(document.documentElement.lang);
    this.shadowRoot.querySelector('.eyebrow').textContent=t.entering;
    this.titleElement.textContent=mode==='safe'?t.safe:t.pvp;
    this.pvpSymbol.toggleAttribute('hidden',mode!=='pvp');this.safeSymbol.toggleAttribute('hidden',mode!=='safe');
    void this.stage.offsetWidth;this.stage.classList.add('visible');
    const ms=Number(duration);if(Number.isFinite(ms)&&ms>0)this.dismiss=setTimeout(()=>this.hide(),ms);
  }
  hide({instant=false}={}){
    clearTimeout(this.fade);clearTimeout(this.dismiss);if(this.stage.hidden)return;
    const done=()=>{this.stage.hidden=true;this.stage.classList.remove('visible','leaving');};
    if(instant||matchMedia('(prefers-reduced-motion: reduce)').matches){done();return;}
    this.stage.classList.add('leaving');this.fade=setTimeout(done,260);
  }
  disconnectedCallback(){clearTimeout(this.fade);clearTimeout(this.dismiss);}
}
if(!customElements.get('kardrune-zone'))customElements.define('kardrune-zone',KardRuneZone);
