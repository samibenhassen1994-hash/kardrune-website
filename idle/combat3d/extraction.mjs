import {adventureLanguage} from './adventure-language.mjs?v=22';
import './level-up.mjs?v=19';
const labels={
 it:['Estrazione riuscita','Tempo scaduto · Bottino perso','Limite forzieri · 2 estrazioni al giorno','Resta fermo'],
 en:['Extraction successful','Time up · Loot lost','Chest limit · 2 extractions per day','Stand still'],
 es:['Extracción exitosa','Tiempo agotado · Botín perdido','Límite de cofres · 2 extracciones diarias','No te muevas'],
 de:['Extraktion erfolgreich','Zeit abgelaufen · Beute verloren','Truhenlimit · 2 Extraktionen pro Tag','Stehen bleiben'],
 ja:['脱出成功','時間切れ・戦利品を失った','宝箱報酬は1日2回まで','動かずに待つ'],
 ko:['탈출 성공','시간 초과 · 전리품 손실','상자 보상은 하루 2회까지','정지 상태 유지'],
 zh:['撤离成功','时间已到 · 战利品丢失','宝箱奖励每天最多两次','保持静止']
};

export function extractionUI(lang,words,card,game,prepareHero){
 const t=adventureLanguage(lang);
 const [title,expired,quota,hold]=labels[lang]||labels.en;
 const clock=document.getElementById('clock'),notice=document.getElementById('extract');
 const [name,hint,kills,chests,lv,duration]=({
  it:['Zaino','Bottino al sicuro solo dopo l’estrazione','Nemici sconfitti','Forzieri','Livello','Tempo'],
  en:['Backpack','Extract to keep this loot','Enemies defeated','Chests','Level','Time'],
  es:['Mochila','Extrae para conservar el botín','Enemigos derrotados','Cofres','Nivel','Tiempo'],
  de:['Rucksack','Beute durch Extraktion sichern','Besiegte Gegner','Truhen','Stufe','Zeit'],
  ja:['バッグ','脱出すると獲得できます','討伐数','宝箱','レベル','時間'],
  ko:['가방','탈출하면 전리품을 획득합니다','처치','상자','레벨','시간'],
  zh:['背包','成功撤离后保留战利品','击败敌人','宝箱','等级','用时']
 })[lang]||['Backpack','Extract to keep this loot','Enemies defeated','Chests','Level','Time'];
 const toggle=document.getElementById('bag'),inventory=document.getElementById('loot');
 toggle.setAttribute('aria-label',name);
 const list=document.createElement('section'),message=document.createElement('small');
 const duel=document.createElement('div');
 duel.className='duel-earned';
 duel.hidden=true;
 duel.style.cssText='margin:4px 0;color:#9be0ba;font-size:11px';
 const duelLabel=({
  it:'Duelli · già accreditati',en:'Duels · already credited',es:'Duelos · ya abonados',
  de:'Duelle · bereits gutgeschrieben',ja:'決闘・受取済み',ko:'결투 · 지급 완료',zh:'对决 · 已到账'
 })[lang]||'Duels · already credited';
 const duelPendingLabel=({it:'Duelli · da estrarre',en:'Duels · to extract',es:'Duelos · por extraer',de:'Duelle · zu extrahieren',ja:'決闘・未持ち帰り',ko:'결투 · 탈출 필요',zh:'对决 · 待撤离'})[lang]||'Duels · to extract';
 const pendingLabel=({it:'Da estrarre',en:'To extract',es:'Por extraer',de:'Zu extrahieren',ja:'未持ち帰り',ko:'탈출 필요',zh:'待撤离'})[lang]||'To extract';
 inventory.append(name,list,duel,message);
 const types=['shards','green','blue','red'];
 const icon=(key)=>'../assets/assets/idle/'+(key==='shards'?'arena/shard':'forge/key_'+key)+'.webp';
 const counts=types.map(key=>{
  const slot=document.createElement('span'),image=new Image(),count=document.createElement('b');
  image.src=icon(key);image.alt=t[key];slot.append(image,count);list.append(slot);return count;
 });
 let displayed;
 function refresh(){
  const {shards,green,blue,red}=game.loot;
  const earned=card.live?.ticket?(game.earned||0):0;
  const pending=card.live?.ticket?(game.pendingDuel||0):0;
  const total=shards+Math.max(0,pending-(game.snapshotPendingDuel||0));
  const limited=game.daily>=2;
  const previous=displayed;
  if(previous&&previous.shards===shards&&previous.green===green&&previous.blue===blue&&previous.red===red&&previous.earned===earned&&previous.pending===pending&&previous.total===total&&previous.limited===limited)return;
  displayed={shards,green,blue,red,earned,pending,total,limited};
  [total+earned,green,blue,red].forEach((value,i)=>counts[i].textContent=value);
  duel.hidden=!earned&&!pending;
  if(pending)duel.textContent=duelPendingLabel+': +'+pending+' '+t.shards;
  else if(earned)duel.textContent=pendingLabel+': '+shards+' · '+duelLabel+': +'+earned+' '+t.shards;
  message.textContent=!card.live?.ticket?words[1]:limited?quota:hint;
 }
 toggle.onclick=()=>{
  inventory.hidden=!inventory.hidden;
  toggle.setAttribute('aria-expanded',String(!inventory.hidden));
  if(!inventory.hidden)refresh();
 };
 const started=performance.now();
 let panel,previous='',lastTicks=0;
 function prepare(){
  if(panel)return;
  prepareHero();
  panel=document.createElement('kardrune-rewards');
  panel.setAttribute('victory','');
  panel.toggleAttribute('reduced-motion',!!card.reducedMotion);
  panel.shadowRoot.querySelector('.panel').setAttribute('aria-label',title);
  function slot(id,value){
   const el=document.createElement('span');el.slot=id;el.textContent=value;
   panel.append(el);return el;
  }
  slot('title',title);
  for(const [i,type] of ['shards','green','blue','red'].entries()){
   const el=slot('item-'+(i+1),'');
   const img=new Image();
   img.alt=t[type];img.style.cssText='display:block;width:clamp(24px,5vh,46px);height:clamp(24px,5vh,46px);object-fit:contain;margin:auto';
   img.src=icon(type);
   el.append(img,document.createElement('b'));img.decode().catch(()=>{});
  }
  const footer=slot('footer','');
  footer.style.cssText='display:block;font:600 12px/1.6 system-ui;white-space:pre-line;color:#ffe4ae';
  document.body.append(panel);
 }
 let levelBox,timeout;
 return {expired,quota,levelUp(event){
  if(!levelBox){
   levelBox=document.createElement('kardrune-level-up');
   levelBox.shadowRoot.querySelector('.level-label').textContent=lv;
   levelBox.shadowRoot.querySelector('.title').textContent=t.up;
   const footer=document.createElement('span');footer.slot='footer';levelBox.append(footer);
   document.body.append(levelBox);
  }
  levelBox.firstChild.textContent=t.atk+' '+event.attack+'  ·  '+t.crit+' '+event.crit+'%';
  levelBox.show({level:event.level});
  clearTimeout(timeout);timeout=setTimeout(()=>levelBox.hide(),1450);
 },update(live){
  if(!live&&game.state==='running'&&performance.now()-started>=600000)game.state='expired';
  const ticks=live?game.serverExitTicks:game.exitTicks;
  const seconds=Math.max(0,Math.ceil(live?(game.remaining??600):600-(performance.now()-started)/1000));
  const text=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')+
   (live?'  ·  '+words[0]+' '+Math.min(2,game.daily||0)+'/2':'');
  if(!inventory.hidden)refresh();
  if(text!==previous){
   previous=text;clock.textContent=text.slice(0,5);clock.style.color=seconds<=60?'#ff8989':'';
   if(live){
    const status=document.getElementById('signal');
    status.textContent='⇧ '+words[0]+'  '+Math.max(0,2-(game.daily||0))+'/2';
    status.classList.toggle('empty',game.daily>=2);
    status.title=game.daily>=2?quota:hint;
   }
  }
  if(ticks===lastTicks&&game.state==='running')return;
  lastTicks=ticks;
  notice.hidden=!ticks||game.state!=='running';
  if(notice.hidden)return;
  prepare();
  notice.textContent=(live&&game.daily>=2&&!game.pendingDuel?quota:hold)+' · '+t.decimal(Math.max(0,3-(ticks-1)/60))+' '+t.second;
  notice.style.setProperty('--progress',Math.min(100,ticks/1.81)+'%');
 },success(loss){
  clearTimeout(timeout);levelBox?.remove();
  prepare();
  const elapsed=Math.floor(game.time);
  const time=Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0');
  const summary='\n'+kills+' '+(game.kills??'—')+'  ·  '+chests+' '+game.chests.filter(c=>c.opened).length+
    '\n'+lv+' '+game.level+'  ·  '+duration+' '+time;
  const score=summary+'\nPvP '+(game.duels||0)+'  ·  +'+((game.earned||0)+(game.duelPaid||0))+' '+t.shards;
  if(loss){
   panel.querySelector('[slot=title]').textContent=loss;
   panel.shadowRoot.querySelector('.title').style.color='#ff9990';
   panel.shadowRoot.querySelector('.items').style.display='none';
   panel.querySelector('[slot=footer]').textContent=words[2]+score;
   panel.show({slots:1});return;
  }
  if(!game.loot.shards&&game.state==='extracted'&&game.daily<2){
   panel.shadowRoot.querySelector('.items').style.display='none';
   const empty={it:'Zaino vuoto',es:'Mochila vacía',de:'Leerer Rucksack',ja:'バッグは空です',ko:'빈 가방',zh:'背包为空'}[lang]||'Empty backpack';
   panel.querySelector('[slot=footer]').textContent=empty+score;
   panel.show({slots:1});return;
  }
  if(game.state==='quota'||game.paid===false){
   panel.shadowRoot.querySelector('.items').hidden=true;
   panel.querySelector('[slot=footer]').textContent=quota+' · '+({it:'Nessun accredito',es:'Sin recompensa',de:'Keine Belohnung',ja:'報酬なし',ko:'보상 없음',zh:'无奖励'}[lang]||'No rewards')+score;
   panel.show({slots:1});
   return;
  }
  const bag=game.loot;
  const items=panel.querySelectorAll('b');
  ['shards','green','blue','red'].forEach((key,i)=>items[i].textContent='+'+bag[key]);
  panel.querySelector('[slot=footer]').textContent=(game.paid?words[3]+' · '+game.daily+'/2':words[1])+score;
  panel.show({slots:4});
 }};
}
