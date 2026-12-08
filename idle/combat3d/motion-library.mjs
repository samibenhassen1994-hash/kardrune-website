import * as T from './vendor/three.module.js';
export function boneKey(name){const key=name.toLowerCase().replace(/^mixamorig\d*[:_]?/,'').replaceAll('_','');const map={pelvis:'hips',spine01:'spine',spine02:'spine1',spine03:'spine2',neck01:'neck'};for(const [side,end]of [['left','l'],['right','r']]){for(const [src,dst]of [['clavicle','shoulder'],['upperarm','arm'],['lowerarm','forearm'],['hand','hand'],['thigh','upleg'],['calf','leg'],['foot','foot'],['ball','toebase']])map[src+end]=side+dst;for(const finger of ['thumb','index','middle','ring','pinky'])for(const n of [1,2,3])map[finger+'0'+n+end]=side+'hand'+finger+n;}return map[key]||key;}
export function captureRestRig(model,{restoreBind=true}={}){
 model.updateMatrixWorld(true);const bindWorld=new Map();model.traverse(o=>{if(o.isSkinnedMesh)for(let i=0;i<o.skeleton.bones.length;i++)bindWorld.set(o.skeleton.bones[i],o.skeleton.boneInverses[i].clone().invert());});
 // Skeleton.pose() ignores the non-bone Armature parent for root bones. Include
 // that parent here, otherwise FBX/glTF axis conversion is applied twice.
 if(restoreBind)for(const [bone,world] of bindWorld){const parent=bindWorld.get(bone.parent)||bone.parent.matrixWorld;const local=parent.clone().invert().multiply(world);local.decompose(bone.position,bone.quaternion,bone.scale);}model.updateMatrixWorld(true);
 const bones=new Map();model.traverse(b=>{if(!b.isBone)return;const key=boneKey(b.name);bones.set(key,{bone:b,local:b.quaternion.clone(),position:b.position.clone(),world:b.getWorldQuaternion(new T.Quaternion()),worldPosition:b.getWorldPosition(new T.Vector3()),parentInverse:new T.Matrix3().setFromMatrix4(b.parent.matrixWorld.clone().invert())});});
 const ys=[...bones.entries()].filter(([key])=>!/(end|tip)$/.test(key)).map(([,b])=>b.worldPosition.y),height=Math.max(...ys)-Math.min(...ys);
 if(!bones.has('hips')||!Number.isFinite(height)||height<=0)throw Error('Scheletro non adatto al catalogo movimenti');return {bones,height};
}
export function retargetMotion(data,rig,name){
 if(data.version!==1||!Array.isArray(data.times)||data.times.length<2||!Number.isFinite(data.duration)||data.duration<=0)throw Error('Movimento non valido');
 const times=Float32Array.from(data.times),tracks=[],missing=[];let matched=0;const q=new T.Quaternion(),local=new T.Quaternion();
 for(const track of data.tracks){const b=rig.bones.get(track.bone);if(!b){missing.push(track.bone);continue;}const count=track.constant?1:times.length;if(track.values.length!==count*4||track.values.some(v=>!Number.isFinite(v)))throw Error('Rotazioni non valide');const values=new Float32Array(count*4),inv=b.world.clone().invert();
  for(let i=0;i<count;i++){q.fromArray(track.values,i*4).normalize();local.copy(b.local).multiply(inv).multiply(q).multiply(b.world).normalize();local.toArray(values,i*4);}
  tracks.push(new T.QuaternionKeyframeTrack(b.bone.name+'.quaternion',track.constant?[0]:times,values));matched++;
 }
 if(matched<15)throw Error('Movimento non compatibile: troppo poche ossa comuni');
 const hips=rig.bones.get('hips');if(data.hips.length===times.length*3){const values=new Float32Array(times.length*3),v=new T.Vector3();for(let i=0;i<times.length;i++){const y=data.hips[i*3+1];if(!Number.isFinite(y))throw Error('Spostamento bacino non valido');v.set(0,y*rig.height,0).applyMatrix3(hips.parentInverse).add(hips.position);v.toArray(values,i*3);}tracks.push(new T.VectorKeyframeTrack(hips.bone.name+'.position',times,values));}
 return {clip:new T.AnimationClip(name,data.duration,tracks),matched,missing};
}
export function createMotionLibrary(){const cache=new Map();return {async get(entry){if(cache.has(entry.id))return cache.get(entry.id);const response=await fetch(entry.url);if(!response.ok)throw Error('Movimento mancante: '+entry.name);const data=await response.json();if(cache.size>=6)cache.delete(cache.keys().next().value);cache.set(entry.id,data);return data;},clear(){cache.clear();}};}
