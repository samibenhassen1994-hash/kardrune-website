import {adventureLanguage} from './adventure-language.mjs?v=22';
import './ricompense.mjs?v=16';

const labels={
 en:['Chest loot','Forge key','Extract to keep your loot','Close'],
 it:['Bottino del forziere','Chiave Officina','Raggiungi l’estrazione per tenere il bottino','Chiudi'],
 es:['Botín del cofre','Llave de forja','Extrae para conservar el botín','Cerrar'],
 de:['Truhenbeute','Schmiedeschlüssel','Erreiche den Ausgang, um die Beute zu behalten','Schließen'],
 ja:['宝箱の戦利品','鍛冶場の鍵','脱出すると戦利品を獲得できます','閉じる'],
 ko:['보물 상자','대장간 열쇠','탈출하면 전리품을 획득합니다','닫기'],
 zh:['宝箱战利品','锻造钥匙','撤离后才能保留战利品','关闭']
};
export function potionLabel(language){
 return ({it:'Pozione HP piccola',es:'Poción de PS pequeña',de:'Kleiner Heiltrank',ja:'小型HPポーション',ko:'소형 HP 물약',zh:'小型生命药水'})[language]||'Small HP potion';
}
export function chestRewards(language,practice,audio,reduced=false){
 const [title,keyLabel,hint,closeLabel]=labels[language]||labels.en;
 const panel=document.createElement('kardrune-rewards');
 panel.toggleAttribute('compact-chest',true);
 panel.toggleAttribute('reduced-motion',reduced);
 const closeButton=panel.shadowRoot.querySelector('.close');
 closeButton.setAttribute('aria-label',closeLabel);
 panel.shadowRoot.querySelector('.panel').setAttribute('aria-label',title);
 panel.setAttribute('aria-live','polite');
 function slot(name,text){
  const node=document.createElement('span');
  node.slot=name;node.textContent=text;panel.append(node);
  return node;
 }
 slot('title',title);
 function item(name,label){
  const node=slot(name,'');
  const img=new Image(),value=document.createElement('b');
  img.alt='';img.style.cssText='width:24px;height:24px;object-fit:contain';
  value.style.cssText='color:#ffda80;font-size:15px';
  const caption=document.createElement('span');caption.textContent=label;
  node.append(img,value,caption);
  return {img,value,caption};
 }
 const shards=item('item-1',adventureLanguage(language).shards),key=item('item-2',keyLabel);
 shards.img.src='../assets/assets/idle/arena/shard.webp';
 key.value.textContent='+1';
 slot('footer',practice||hint);
 document.body.append(panel);
 let cancelReveal,expiry;
 function close(){
  if(!expiry)return;
  cancelReveal?.();clearTimeout(expiry);expiry=null;panel.hide();
 }
 closeButton.onclick=close;
 addEventListener('keydown',e=>{if(e.code==='Escape')close();});
 addEventListener('pagehide',close,{once:true});
 return {close,show(event,mixer){
  const potion=event.potion===1;
  if((!potion&&!['red','green','blue'].includes(event.key))||!Number.isFinite(event.shards))return;
  close();
  shards.value.textContent='+'+event.shards;
  key.caption.textContent=potion?potionLabel(language):keyLabel;
  key.img.alt=potion?'':adventureLanguage(language)[event.key];
  key.img.src=potion?'./pozione-hp-piccola.png':'../assets/assets/idle/forge/key_'+event.key+'.webp';
  // Wait for the actual lid animation, including on slower devices.
  function reveal(){
   cancelReveal?.();
   clearTimeout(expiry);
   if(document.hidden){panel.hide();expiry=null;return;}
   expiry=setTimeout(close,2200);
   panel.show({slots:2});
   audio.play('chest-reveal',1,()=>!!expiry);
  }
  if(!mixer){reveal();return;}
  cancelReveal=()=>{mixer.removeEventListener('finished',reveal);cancelReveal=null;};
  mixer.addEventListener('finished',reveal);
  expiry=setTimeout(reveal,3500);
  audio.play('chest-open',1,()=>!!expiry);

 }};
}
