import * as T from './vendor/three.module.js';

// Small, generated textures shared by the whole arena; no extra downloads or post-processing.
export function addTeamEnvironment(scene,arena){
 arena.rotation.y-=.72;
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
 const ctx=canvas.getContext('2d'),sky=ctx.createLinearGradient(0,0,0,512);
 sky.addColorStop(0,'#427fce');sky.addColorStop(.45,'#82c4ef');sky.addColorStop(.68,'#d7eafa');sky.addColorStop(1,'#e6eddf');ctx.fillStyle=sky;ctx.fillRect(0,0,1024,512);
 let seed=684;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<24;i++){const x=random()*1024,y=100+random()*150,w=30+random()*55;for(let j=0;j<5;j++){ctx.fillStyle='rgba(255,255,255,.18)';ctx.beginPath();ctx.ellipse(x+(j-2)*w*.36,y+Math.sin(j)*7,w*.6,10+random()*12,0,0,Math.PI*2);ctx.fill();}}
 const skyMap=new T.CanvasTexture(canvas);skyMap.colorSpace=T.SRGBColorSpace;skyMap.mapping=T.EquirectangularReflectionMapping;scene.background=skyMap;
 const grass=document.createElement('canvas');grass.width=grass.height=512;const g=grass.getContext('2d');g.fillStyle='#61843e';g.fillRect(0,0,512,512);
 for(let i=0;i<14000;i++){const x=random()*512,y=random()*512;g.strokeStyle=['#77954c','#9bab59','#4d7037','#597b39'][i%4];g.lineWidth=.6+random()*1.1;g.beginPath();g.moveTo(x,y);g.lineTo(x-2+random()*4,y-2-random()*6);g.stroke();}
 const map=new T.CanvasTexture(grass);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(9,9);map.anisotropy=4;
 const ground=new T.Mesh(new T.CircleGeometry(18,64),new T.MeshLambertMaterial({map,color:0xffffff}));ground.name='Arena surrounding grass';ground.rotation.x=-Math.PI/2;ground.position.y=-.12;scene.add(ground);
 return ()=>{scene.background=null;skyMap.dispose();};
}
