import {createRuneBolt,TIMING} from './dardo-runico.mjs';
export const mage=id=>['aria','lira','neris'].includes(id);
import * as T from './vendor/three.module.js';
import {frameUV} from './skill-cinematics.mjs';

export async function territoryEffects(scene,camera,renderer,config,actors,hero,card){
 const base='lab-assets/'+config.effect+'_add_1024';
 const [meta,atlas,map]=await Promise.all([
  ...['flipbook','atlas'].map(ext=>fetch(base+'.'+ext+'.json').then(r=>r.json())),
  new T.TextureLoader().loadAsync(base+'.png')
 ]);
 map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter;
 renderer.initTexture(map);
 const frames=Object.values(atlas.frames).map(f=>({...f,uv:frameUV(f.frame,atlas.meta.size)}));
 const sprite=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,transparent:true,
  blending:meta.blend==='additive'?T.AdditiveBlending:T.NormalBlending}));
 scene.add(sprite);sprite.visible=false;
 const band=hero?document.getElementById('cinema'):null;
 if(band){
 band.querySelector('img').src=hero.cutin;
 band.querySelector('strong').textContent=card.skillName;
 band.querySelector('small').textContent=hero.name;
 }
 const arc=new T.RingGeometry(.77,.86,26,1,-1.2,2.4);
 const slashes=(hero?actors:[actors[0]]).map((actor,i)=>{
  const mesh=new T.Mesh(arc,new T.MeshBasicMaterial({color:i?0xff6340:0xffe684,side:T.DoubleSide,transparent:true,depthWrite:false}));
  scene.add(mesh);mesh.visible=false;
  return {mesh,start:-10,target:0,hit:-10};
 });
 const bolt=mage(card?.hero)?createRuneBolt(T,scene):null;
 const from=new T.Vector3(),to=new T.Vector3();
 let start=-10,target=0,shot=null;

 return {
  dispose(){
   bolt?.dispose();
   for(const {mesh} of slashes){scene.remove(mesh);mesh.material.dispose();}
   scene.remove(sprite);sprite.material.dispose();map.dispose();arc.dispose();
  },
  event(e){
   if(e.type==='action'){
    if(bolt&&e.actor===0&&e.kind==='auto'){
     shot=e;
     from.copy(actors[0].position);from.y+=1.14;
     to.copy(actors[e.target].position);to.y+=.8;
     bolt.cast({from,to});
     return;
    }
    const swing=slashes[e.actor];swing.start=e.impactAt-.2;swing.target=e.target;
    if(e.kind==='skill'){
     start=e.impactAt-.12;target=config.target==='self'?0:e.target;
     band?.animate([{transform:'translateX(-105%)',opacity:0},{transform:'none',opacity:1,offset:.16},{transform:'none',opacity:1,offset:.8},{transform:'translateX(105%)',opacity:0}],740);
    }
   }
   if(e.type==='damage'&&e.amount)slashes[e.target].hit=e.time;
  },
  draw(time){
   if(shot){
    // Use the authoritative impact, including when a network frame arrives late.
    const elapsed=(time-shot.time)*TIMING.impact/(shot.impactAt-shot.time);
    if(elapsed>=TIMING.end){bolt.stop();shot=null;}
    else {
     if(elapsed<TIMING.impact){
      to.copy(actors[shot.target].position);to.y+=.8;
      if(elapsed<TIMING.release){from.copy(actors[0].position);from.y+=1.14;}
      bolt.cast({from,to});
     }
     bolt.seek(elapsed);
    }
   }
   for(let i=0;i<slashes.length;i++){
    const {mesh,start,target,hit}=slashes[i],t=(time-start)/.34;
    const a=actors[i],b=actors[target];
    if(time-hit<.2)a.position.y+=.13*Math.sin((time-hit)*Math.PI*5);
    mesh.visible=t>=0&&t<1;
    if(!mesh.visible)continue;
    mesh.position.copy(a.position).lerp(b.position,.56);mesh.position.y+=.87;
    mesh.quaternion.copy(camera.quaternion);mesh.rotateZ((i?-1:1)*(t*2.9-1.5));
    mesh.scale.set(1,.5,1);mesh.material.opacity=Math.sin(Math.PI*t);
   }
   const t=(time-start)/.85;
   sprite.visible=t>=0&&t<1;
   if(!sprite.visible)return;
   const f=frames[Math.floor(t*frames.length)],[x,y,w,h]=f.uv;
   map.offset.set(x,y);map.repeat.set(w,h);
   sprite.center.set(f.pivot?.x??meta.pivot[0],1-(f.pivot?.y??meta.pivot[1]));
   sprite.position.copy(actors[target].position);sprite.position.y+=meta.anchor==='ground'?.05:1;
   const size=Math.min(3,config.effectSize);
   sprite.scale.set(size*f.sourceSize.w/f.sourceSize.h,size,1);
   sprite.material.opacity=Math.min(1,(1-t)*5);
  }
 };
}
