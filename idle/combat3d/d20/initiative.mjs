import {createLoadingScreen} from '../loading-screen.mjs?v=20261212a';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {createD20Throw} from './d20.mjs';

// Each pair is in canonical server order. selfIndex only selects the local side.
export async function playInitiative({attempts,selfIndex,scene,camera,renderer}){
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
  renderer.render(scene,camera);renderer.getContext().finish();loading.set(95);await loading.finish();
  for(const pair of attempts){
   const values=[pair[selfIndex],pair[1-selfIndex]];
   const throws=values.map((result,i)=>createD20Throw(mapping,{result,scale:.52,startXZ:[i?1.5:-1.5,-.4],toXZ:[i?.7:-.7,0]}));
   let impacts=0;label.textContent='';
   await new Promise(resolve=>{
    const start=performance.now();
    function frame(now){
     const ms=now-start;
     for(let i=0;i<2;i++){
      const pose=throws[i].sample(ms);dice[i].position.fromArray(pose.position);dice[i].quaternion.fromArray(pose.quaternion);
      dice[i].traverse(n=>{if(n.isMesh&&n.material.emissive)n.material.emissive.setHex(pose.done?(values[i]===20?0xb87805:values[i]===1?0xa51212:0):0);});
     }
     if(impacts<2&&ms>=[572,836][impacts])bounce([.12,.06][impacts++]);
     if(ms>=1100)label.textContent=values.join('  ·  ');
     renderer.render(scene,camera);
     if(ms<1650)requestAnimationFrame(frame);else resolve();
    }requestAnimationFrame(frame);
   });
  }
 }finally{
  loading.dispose();label.textContent='';dice.forEach(d=>scene.remove(d));materials.forEach(m=>m.dispose());
  asset.scene.traverse(n=>{if(n.isMesh)n.geometry.dispose();});
  const textures=new Set(materials.flatMap(m=>Object.values(m).filter(v=>v?.isTexture)));textures.forEach(t=>t.dispose());
  window.removeEventListener('pointerdown',unlock);await sound?.close();
 }
}
