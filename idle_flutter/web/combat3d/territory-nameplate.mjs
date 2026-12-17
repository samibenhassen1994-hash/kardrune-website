export function peerVitals(profile){
 const [rawHp,max,level]=profile||[];
 if(!Number.isFinite(rawHp)||!Number.isFinite(max)||max<=0||
    !Number.isInteger(level)||level<1)return null;
 const hp=Math.max(0,Math.min(max,rawHp)),ratio=hp/max;
 return {hp,max,level,ratio,tone:ratio<=.25?'low':ratio<=.5?'mid':'full'};
}

export function peerNameplate(name,levelLabel,open){
 const el=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
 const element=el('button','ally');element.type='button';element.hidden=true;
 element.onclick=open;
 const header=el('span','ally-heading'),nameText=el('span','ally-name');
 const level=el('span','ally-level'),hp=el('span','ally-hp');
 const fill=el('span','ally-hp-fill'),hpText=el('span','ally-hp-text');
 const skill=el('span','ally-skill');
 header.append(nameText,level);hp.append(fill,hpText);element.append(header,hp,skill);
 let previous,previousName,previousCaption,previousFriendly;
 function update(label,profile,caption){
  const next=peerVitals(profile),friendly=!!profile?.[5];
  if(label!==previousName||friendly!==previousFriendly){
   nameText.textContent=(friendly?'✓ ':'')+label;
   element.classList.toggle('friend',friendly);
  }
  if(caption!==previousCaption){
   skill.textContent=caption?'✦ '+caption:'';
   skill.hidden=!caption;
  }
  if(next?.level!==previous?.level||next?.ratio!==previous?.ratio||
     next?.hp!==previous?.hp||next?.max!==previous?.max||previousName===undefined){
   level.hidden=hp.hidden=!next;
   if(next){
    level.textContent=levelLabel+' '+next.level;
    hp.dataset.tone=next.tone;
    fill.style.transform='scaleX('+next.ratio+')';
    hpText.textContent=Math.round(next.hp)+' / '+Math.round(next.max);
   }
  }
  if(label!==previousName||next?.level!==previous?.level||
     next?.hp!==previous?.hp||next?.max!==previous?.max){
   element.setAttribute('aria-label',label+(next?' · '+level.textContent+' · '+hpText.textContent:''));
  }
  previous=next;previousName=label;previousCaption=caption;previousFriendly=friendly;
 }
 update(name,null,null);
 return {element,skill,update};
}
