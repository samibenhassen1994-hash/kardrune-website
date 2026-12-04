import * as T from './vendor/three.module.js';
import {clone} from './vendor/SkeletonUtils.js';
import {captureRestRig} from './motion-library.mjs';
export async function loadGoblin(){
 const {FBXLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/loaders/FBXLoader.js');
 const manager=new T.LoadingManager();
 manager.setURLModifier(u=>u.startsWith('blob:')||u.startsWith('data:')?u:new URL('GoblinLootrunner.png',location.href).href);
 const response=await fetch('GoblinLootrunner.fbx');if(!response.ok)throw Error('Goblin FBX missing');
 const root=new FBXLoader(manager).parse(await response.arrayBuffer(),'');
 const texture=await new T.TextureLoader().loadAsync('GoblinLootrunner.png');texture.colorSpace=T.SRGBColorSpace;
 root.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material||[])){m.map=texture;m.color?.set(0xffffff);m.needsUpdate=true;}});
 return root;
}
export function makeGoblin(source,{scene,art,x,z,rotation,height}){
 const model=new T.Group(),root=clone(source);model.add(root);
 const rig=captureRestRig(root);const box=new T.Box3().setFromObject(root);
 const size=box.max.y-box.min.y;if(!Number.isFinite(size)||size<=0)throw Error('Goblin bounds invalid');
 root.scale.multiplyScalar(height/size);root.updateMatrixWorld(true);root.position.y-=new T.Box3().setFromObject(root).min.y;
 model.position.set(x,0,z);model.rotation.y=rotation;art?.characters(root);scene.add(model);
 const mixer=new T.AnimationMixer(root),actions={};
 const run=source.animations.find(c=>/run|walk/i.test(c.name))||source.animations[0];
 if(run){actions.Walking=mixer.clipAction(run.clone());}
 const pose=new T.AnimationClip('Idle',1,[]);actions.Idle=mixer.clipAction(pose);actions.Waiting=mixer.clipAction(pose);
 actions.Attack=mixer.clipAction(new T.AnimationClip('Attack',1,[]));
 return {model,mixer,actions,hands:[],walkBones:[],rig,baseX:x,baseZ:z,baseYaw:rotation};
}
