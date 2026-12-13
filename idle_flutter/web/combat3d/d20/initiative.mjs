import {sceneStart} from '../scene-sync.mjs';
import {createLoadingScreen} from '../loading-screen.mjs?v=20261213a';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {createD20Throw} from './d20.mjs';

// Each pair is in canonical server order. selfIndex only selects the local side.
export async function playInitiative(data){
 const {attempts,selfIndex,scene,camera,renderer}=data;
 if(!attempts?.length)return;
 const loading=createLoadingScreen();loading.set(5);
 const Audio=window.AudioContext||window.webkitAudioContext;
 const sound=Audio?new Audio():null;
 const unlock=()=>sound?.resume().catch(()=>{});
 window.addEventListener('pointerdown',unlock);
 void sound?.resume().catch(()=>{});
 const [asset,mapping]=await Promise.all([
  new GLTFLoader().loadAsync(matchMedia('(pointer:coarse), (max-width:700px)').matches?'d20/d20-zaffiro-mobile.glb':'d20/d20-zaffiro.glb'),
  fetch('d20/d20-faces.json').then(r=>r.json())
 ]).catch(error=>{loading.dispose();window.removeEventListener('pointerdown',unlock);void sound?.close();throw error;});
 loading.set(55);
 const dice=[asset.scene,asset.scene.clone(true)];
 const materials=[];
 for(const die of dice){
  die.traverse(node=>{if(node.isMesh){node.castShadow=true;node.material=node.material.clone();materials.push(node.material);}});
  die.scale.setScalar(.52);scene.add(die);
 }
 function bounce(level){
  if(sound?.state!=='running'||localStorage.getItem('kardrune-arena-muted')==='true'||localStorage.getItem('idle-audio-v1-sfx')==='false')return;
  const tone=sound.createOscillator(),gain=sound.createGain(),now=sound.currentTime;
  tone.type='triangle';tone.frequency.setValueAtTime(330,now);tone.frequency.exponentialRampToValueAtTime(75,now+.07);
  gain.gain.setValueAtTime(level*Math.min(1,Math.max(0,Number(localStorage.getItem('idle-audio-v1-sfxVolume')??.7))),now);gain.gain.exponentialRampToValueAtTime(.001,now+.09);
  tone.connect(gain).connect(sound.destination);tone.start();tone.stop(now+.1);
 }
 const label=document.getElementById('announcement');
 try{
  camera.position.set(0,Math.max(4,4/camera.aspect),2.1);camera.lookAt(0,.35,0);
  dice.forEach((die,i)=>die.position.set(i?.7:-.7,.6,0));
  loading.set(75);if(renderer.compileAsync)await renderer.compileAsync(scene,camera);
  const sequences=attempts.map(pair=>{
   const values=[pair[selfIndex],pair[1-selfIndex]];
   const frames=values.map((result,i)=>{
    const motion=createD20Throw(mapping,{result,scale:.52,startXZ:[i?1.5:-1.5,-.4],toXZ:[i?.7:-.7,0]});
    return Array.from({length:199},(_,k)=>motion.sample(k*1000/120));
   });
   return {values,frames};
  });
  const table=new Image();table.src='d20/table.webp';await table.decode();
  for(const sample of [0,70,130,0]){
   dice.forEach((die,i)=>{const pose=sequences[0].frames[i][sample];die.position.fromArray(pose.position);die.quaternion.fromArray(pose.quaternion);});
   renderer.render(scene,camera);await new Promise(requestAnimationFrame);
  }
  const epoch=await sceneStart(data,loading);
  for(const [index,{values,frames}] of sequences.entries()){
   if(data.words)document.querySelectorAll('.roll-score').forEach(el=>el.textContent='…');
   let impacts=0;label.textContent=data.words?.[index?1:0]||'';
   await new Promise(resolve=>{
    const start=epoch+index*1650;
    function frame(now){
     const ms=Math.max(0,now-start);
     for(let i=0;i<2;i++){
      const pose=frames[i][Math.min(198,Math.floor(ms*.12))];dice[i].position.fromArray(pose.position);dice[i].quaternion.fromArray(pose.quaternion);
      dice[i].traverse(n=>{if(n.isMesh&&n.material.emissive)n.material.emissive.setHex(pose.done?(values[i]===20?0xb87805:values[i]===1?0xa51212:0):0);});
     }
     if(impacts<2&&ms>=[572,836][impacts])bounce([.12,.06][impacts++]);
     if(ms>=1100){
      const score=values.join('   VS   ');
      if(data.words)document.querySelectorAll('.roll-score').forEach((el,k)=>{if(el.textContent!==String(values[k]))el.textContent=String(values[k]);});
      label.textContent=data.words?data.words[values[0]===values[1]?1:0]:score;
     }
     renderer.render(scene,camera);
     if(ms<1650)requestAnimationFrame(frame);else resolve();
    }requestAnimationFrame(frame);
   });
  }
 }finally{
  loading.dispose();if(!data.words)label.textContent='';dice.forEach(d=>scene.remove(d));materials.forEach(m=>m.dispose());
  asset.scene.traverse(n=>{if(n.isMesh)n.geometry.dispose();});
  const textures=new Set(materials.flatMap(m=>Object.values(m).filter(v=>v?.isTexture)));textures.forEach(t=>t.dispose());
  window.removeEventListener('pointerdown',unlock);await sound?.close();
 }
}
