// Render only authoritative, de-duplicated combat events from OnlineReplica.
export function matchFeed(stage, snapshot, heroes, registry, t){
 const list=document.createElement('ol');
 list.className='match-feed';
 stage.append(list);
 const skills=new Map(registry.skills.map(s=>[s.id,s.name]));
 const attack=({it:'Attacco',es:'Ataque',de:'Angriff',ja:'攻撃',ko:'공격',zh:'攻击'})[snapshot.language]||'Attack';
 function push(e){
  const i=e.actor;
  if(!heroes[i])return;
  let label,value='';
  switch(e.type){
   case 'damage':label=e.critical?t.crit:skills.get(e.skillId)||attack;value='−'+e.amount;break;
   case 'heal':label=heroes[i].name;value='+'+e.amount;break;
   case 'skill':label=skills.get(e.skillId)||heroes[i].name;break;
   case 'block':label=t.barrier;value=e.amount?String(Math.round(e.amount)):'';break;
   case 'miss':label=t.dodge;break;
   case 'death':label=heroes[i].name;value='KO';break;
   default:return;
  }
  const who=e.type==='miss'?e.target:i;
  const avatar=who<3?snapshot.playerAvatar:snapshot.opponentAvatar;
  const row=document.createElement('li'),icon=new Image(),portrait=new Image(),text=document.createElement('span'),number=document.createElement('b');
  row.className=(who<3?'mine':'rival')+(e.critical?' big-hit':'');
  icon.src='../assets/assets/idle/avatars/avatar_'+(['player','king','guard','vassal'].includes(avatar)?avatar:'player')+'.webp';
  icon.alt=(who<3?snapshot.playerName:snapshot.opponent)||'';
  portrait.src=heroes[who].cutin;portrait.alt=heroes[who].name;
  text.textContent=label;number.textContent=value;
  row.title=icon.alt+' · '+portrait.alt+' · '+label+' '+value;
  row.append(icon,portrait,text,number);
  list.prepend(row);
  while(list.children.length>3)list.lastElementChild.remove();
 }
 return {push,dispose:()=>list.remove()};
}
