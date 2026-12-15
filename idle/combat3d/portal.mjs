import {playAdventureTransition} from './transizioni.mjs';
export function portal(type, image, label){
 const el=document.createElement('div');
 el.className='adventure-transition';
 el.style.cssText='position:fixed;z-index:2147483647;pointer-events:auto';
 el.innerHTML='<div class="at-backdrop"></div><div class="at-character"><img alt=""></div><div class="at-particles">'+ '<i></i>'.repeat(24)+'</div><div class="at-copy"><span class="at-rule"></span><span class="at-label"></span><span class="at-rule"></span></div>';
 el.querySelector('img').src=image;
 el.querySelector('.at-label').textContent=label;
 document.body.append(el);
 const sound=new Audio('./teleport.mp3');
 const volume=Number(localStorage.getItem('idle-audio-v1-sfxVolume')??.7);
 sound.volume=Number.isFinite(volume)?Math.max(0,Math.min(1,volume)):.7;
 if(localStorage.getItem('idle-audio-v1-sfx')!=='false')sound.play().catch(()=>{});
 return playAdventureTransition(el,type).finally(()=>{el.remove();sound.pause();});
}
