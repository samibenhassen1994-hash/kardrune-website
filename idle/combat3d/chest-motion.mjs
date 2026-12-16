// The server/game clock controls completion; the pose is cosmetic.
export function chestMotionTime(opening,now,duration){
 if(!Number.isFinite(opening?.start)||!Number.isFinite(now))return null;
 return Math.max(0,Math.min(duration,(now-opening.start)*duration/2.5));
}

// Retargeted hip movement and bent legs can drive the rig below its normal
// contact plane. Correct only the visual root, not the simulated player.
export function captureChestFootFloor(root,rig,body,point){
 const feet=['leftfoot','rightfoot','lefttoebase','righttoebase']
  .map(name=>rig.bones.get(name)?.bone).filter(Boolean);
 if(!feet.length)return ()=>0;
 function floor(){
  root.updateWorldMatrix(true,false);
  let y=Infinity;
  for(const foot of feet){
   foot.updateWorldMatrix(true,false);
   y=Math.min(y,foot.matrixWorld.elements[13]);
  }
  return y-root.matrixWorld.elements[13];
 }
 const neutral=floor();
 const soles=[];
 let soleNeutral=Infinity;
 // Sample the actual skin near the soles once, not every vertex every frame.
 // Contacts at the ankles alone miss heel/toe penetration on large shoes.
 if(body&&point){
  root.updateMatrixWorld(true);
  const base=root.matrixWorld.elements[13];
  body.traverse(mesh=>{
   const count=mesh.isSkinnedMesh?mesh.geometry.attributes.position.count:0;
   if(!count)return;
   const cells=new Map();
   for(let i=0;i<count;i++){
    mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
    if(point.y>base+.22)continue;
    const key=Math.floor((point.x-root.position.x)/.09)+','+Math.floor((point.z-root.position.z)/.09);
    const prev=cells.get(key);
    if(!prev||point.y<prev.y)cells.set(key,{i,y:point.y});
   }
   for(const {i,y} of [...cells.values()].sort((a,b)=>a.y-b.y).slice(0,48)){
    soles.push([mesh,i]);soleNeutral=Math.min(soleNeutral,y-base);
   }
  });
 }
 return ()=>{
  let lift=neutral-floor();
  if(soles.length){
   root.updateMatrixWorld(true);
   const base=root.matrixWorld.elements[13];
   let y=Infinity;
   for(const [mesh,i] of soles){
    mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
    y=Math.min(y,point.y-base);
   }
   lift=Math.max(lift,soleNeutral-y+(y<soleNeutral?.005:0));
  }
  return Math.max(0,lift);
 };
}
