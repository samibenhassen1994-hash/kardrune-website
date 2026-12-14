const labels={
 it:['Estrazione riuscita','Tempo scaduto · Bottino perso','Limite raggiunto · 2 estrazioni al giorno','Resta fermo'],
 en:['Extraction successful','Time up · Loot lost','Daily limit reached · 2 extractions','Stand still'],
 es:['Extracción exitosa','Tiempo agotado · Botín perdido','Límite diario · 2 extracciones','No te muevas'],
 de:['Extraktion erfolgreich','Zeit abgelaufen · Beute verloren','Tageslimit erreicht · 2 Extraktionen','Stehen bleiben'],
 ja:['脱出成功','時間切れ・戦利品を失った','本日の報酬上限（2回）に到達','動かずに待つ'],
 ko:['탈출 성공','시간 초과 · 전리품 손실','일일 보상 한도 2회 도달','정지 상태 유지'],
 zh:['撤离成功','时间已到 · 战利品丢失','已达每日两次奖励上限','保持静止']
};

export function extractionUI(lang,words,card,game,prepareHero){
 const [title,expired,quota,hold]=labels[lang]||labels.en;
 const clock=document.getElementById('clock'),notice=document.getElementById('extract');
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
   img.alt=type;img.style.cssText='display:block;width:clamp(24px,5vh,46px);height:clamp(24px,5vh,46px);object-fit:contain;margin:auto';
   img.src='../assets/assets/idle/'+(i?'forge/key_'+type:'arena/shard')+'.webp';
   el.append(img,document.createElement('b'));img.decode().catch(()=>{});
  }
  slot('footer','').style.fontSize='12px';
  document.body.append(panel);
 }
 return {expired,quota,update(live){
  if(!live&&game.state==='running'&&performance.now()-started>=600000)game.state='expired';
  const ticks=live?game.serverExitTicks:game.exitTicks;
  const seconds=Math.max(0,Math.ceil(live?(game.remaining??600):600-(performance.now()-started)/1000));
  const text=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')+
   (live?'  ·  '+words[0]+' '+Math.min(2,game.daily||0)+'/2':'');
  if(text!==previous){
   previous=text;clock.textContent=text;clock.style.color=seconds<=60?'#ff8989':'';
   if(live)document.getElementById('signal').textContent=game.daily>=2?quota:'⇧ '+words[0]+' · LIVE';
  }
  if(ticks===lastTicks&&game.state==='running')return;
  lastTicks=ticks;
  notice.hidden=!ticks||game.state!=='running';
  if(notice.hidden)return;
  prepare();
  notice.textContent=(live&&game.daily>=2?quota:hold)+' · '+Math.max(0,3-(ticks-1)/60).toFixed(1)+' s';
  notice.style.setProperty('--progress',Math.min(100,ticks/1.81)+'%');
 },success(){
  prepare();
  if(game.state==='quota'||game.paid===false){
   panel.shadowRoot.querySelector('.items').hidden=true;
   panel.querySelector('[slot=footer]').textContent=quota+' · '+({it:'Nessun accredito',es:'Sin recompensa',de:'Keine Belohnung',ja:'報酬なし',ko:'보상 없음',zh:'无奖励'}[lang]||'No rewards');
   panel.show({slots:1});
   return;
  }
  const bag=game.loot;
  const items=panel.querySelectorAll('b');
  ['shards','green','blue','red'].forEach((key,i)=>items[i].textContent='+'+bag[key]);
  panel.querySelector('[slot=footer]').textContent=game.paid?words[3]+' · '+game.daily+'/2':words[1];
  panel.show({slots:4});
 }};
}
