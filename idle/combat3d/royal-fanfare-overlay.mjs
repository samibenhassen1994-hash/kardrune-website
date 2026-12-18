// Adapted from the supplied Meshy overlay. No extra renderer or blocking input.
const titles={it:'La Fanfara Reale',en:'Royal Fanfare',es:'Fanfarria real',de:'Königliche Fanfare',ja:'王家のファンファーレ',ko:'왕실의 팡파르',zh:'皇家号角'};
export function showRoyalFanfare(language,caption,reduced){
 if(document.hidden)return;
 const root=document.createElement('section'),stage=document.createElement('div');
 root.id='royal-fanfare';root.inert=true;root.setAttribute('aria-hidden','true');
 root.classList.toggle('reduced',!!reduced);
 stage.className='royal-stage';
 const title=document.createElement('h2'),desc=document.createElement('p');
 title.textContent=titles[language]||titles.en;desc.textContent=caption;
 function asset(file,cls){
  const img=new Image();img.className=cls;img.alt='';img.src=new URL(file,import.meta.url).href;return img;
 }
 const masked=asset('./royal-chest-transparent.png','royal-image');
 stage.append(asset('./royal-trumpet.svg','royal-horn royal-left'),asset('./royal-trumpet.svg','royal-horn royal-right'),masked);
 root.append(title,desc,stage);document.body.append(root);
 let reveal,finish;
 function remove(){clearTimeout(reveal);clearTimeout(finish);removeEventListener('pagehide',remove);root.remove();}
 addEventListener('pagehide',remove,{once:true});
 reveal=setTimeout(()=>{
  root.classList.add('revealed');
  if(reduced||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const extent=Math.min(stage.clientWidth*.29,54);
  for(let i=0;i<12;i++){
   const spark=document.createElement('i'),a=i*Math.PI/6,d=extent*(.55+(i%7)*.07);
   spark.style.setProperty('--dx',Math.cos(a)*d+'px');
   spark.style.setProperty('--dy',Math.sin(a)*d*.63+'px');
   spark.style.setProperty('--spark',i%3===0?'#8bc4ff':'#ffdb82');
   stage.append(spark);
  }
 },reduced?0:820);
 finish=setTimeout(remove,4800);
}
