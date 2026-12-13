import * as T from './vendor/three.module.js';
import {boneKey} from './motion-library.mjs?v=20261208b';
export const gateSeconds=.8;
export function entrancePoint(start,exit,end,t){
 const progress=Math.max(0,Math.min(1,t)),split=.42;
 const a=progress<split?start:exit,b=progress<split?exit:end,u=progress<split?progress/split:(progress-split)/(1-split);
 return a.map((v,i)=>v+(b[i]-v)*u);
}
export function createGateEntrance({arena,clips,fighters,walk,scene,camera,render,update,signal}){
 const spawn=arena.getObjectByName('Ingresso_Spawn'),exit=arena.getObjectByName('Ingresso_Uscita'),clip=clips.find(c=>c.name==='grata_alza');
 if(!spawn||!exit||!clip)return {play:async()=>{},cancel(){},dispose(){}};
 arena.updateMatrixWorld(true);const start=spawn.getWorldPosition(new T.Vector3()),middle=exit.getWorldPosition(new T.Vector3()),mixer=new T.AnimationMixer(arena),gate=mixer.clipAction(clip);
 const list=Object.values(fighters),dest=list.map(f=>f.model.position.clone());let raf=0,resolve,finished=false;
 const basis=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2),inverse=basis.clone().invert();
 function openAt(t){gate.enabled=true;gate.paused=false;gate.time=t;mixer.update(0);gate.paused=true;}
 function finish(){if(finished)return;finished=true;cancelAnimationFrame(raf);gate.play();openAt(clip.duration);list.forEach((f,i)=>{f.model.position.copy(dest[i]);f.model.rotation.y=f.baseYaw;f.mixer.stopAllAction();const idle=f.actions.Waiting||f.actions.Idle;idle?.reset().play();f.mixer.update(0);if(idle)idle.paused=true;});resolve?.();}
 function visibility(){if(document.hidden)finish();}
 return {play(epoch=performance.now()){if(finished||signal.aborted||document.hidden){finish();return Promise.resolve();}gate.reset().setLoop(T.LoopOnce,1).play();gate.clampWhenFinished=true;list.forEach(f=>{f.mixer.stopAllAction();f.actions.Walking?.reset().setLoop(T.LoopRepeat,Infinity).play();});return new Promise(done=>{resolve=done;let last=performance.now(),time=0;function frame(now){if(signal.aborted)return finish();const dt=Math.min(.05,(now-last)/1000);last=now;time=Math.max(0,(now-epoch)/1000);openAt(Math.min(1,time/gateSeconds)*clip.duration);list.forEach((f,i)=>{const t=(time-gateSeconds-i*.55)/2.6,position=entrancePoint([start.x,start.z],[middle.x,middle.z],[dest[i].x,dest[i].z],t);f.model.position.set(position[0],dest[i].y,position[1]);const next=entrancePoint([start.x,start.z],[middle.x,middle.z],[dest[i].x,dest[i].z],t+.01);if(t<1)f.model.rotation.y=Math.atan2(next[0]-position[0],next[1]-position[1]);f.mixer.update(dt);if(!f.actions.Walking&&walk&&t>0&&t<1){const pose=walk.frames[Math.floor(time*walk.fps)%walk.frames.length];for(const b of f.walkBones){const rotation=pose[boneKey(b.bone.name)];if(rotation){const q=basis.clone().multiply(new T.Quaternion().fromArray(rotation)).multiply(inverse);b.bone.quaternion.copy(b.local).multiply(b.rest.clone().invert().multiply(q).multiply(b.rest));}}}});update();render(scene,camera);if(time>=gateSeconds+(list.length-1)*.55+2.6+.2)finish();else raf=requestAnimationFrame(frame);}document.addEventListener('visibilitychange',visibility);signal.addEventListener('abort',finish,{once:true});frame(performance.now());});},cancel:finish,dispose(){finish();mixer.stopAllAction();mixer.uncacheRoot(arena);document.removeEventListener('visibilitychange',visibility);signal.removeEventListener('abort',finish);}};
}
