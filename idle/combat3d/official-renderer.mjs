import * as T from './vendor/three.module.js';
import {QUALITY_PRESETS,resolveQuality} from './rendering-quality.mjs';

// Procedural studio/sky environment, not a photographed HDRI. It supplies soft
// reflection structure without replacing the arena's authored background/fog.
function makeEnvironment(renderer){
 const width=128,height=64,data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const sky=Math.max(0,1-y/(height*.65));
  const window=Math.exp(-((x/width-.22)**2/.008+(y/height-.3)**2/.025));
  const i=(y*width+x)*4;
  data[i]=Math.min(255,60+sky*110+window*85);
  data[i+1]=Math.min(255,55+sky*112+window*83);
  data[i+2]=Math.min(255,66+sky*116+window*70);data[i+3]=255;
 }
 const texture=new T.DataTexture(data,width,height,T.RGBAFormat);
 texture.colorSpace=T.SRGBColorSpace;texture.mapping=T.EquirectangularReflectionMapping;texture.needsUpdate=true;
 const generator=new T.PMREMGenerator(renderer);
 try{return generator.fromEquirectangular(texture);}finally{texture.dispose();generator.dispose();}
}

export function createOfficialRenderer(renderer,scene,{quality=QUALITY_PRESETS.medium}={}){
 const previous={environment:scene.environment,toneMapping:renderer.toneMapping,exposure:renderer.toneMappingExposure,colorSpace:renderer.outputColorSpace,shadows:renderer.shadowMap.enabled,shadowType:renderer.shadowMap.type};
 const materials=new Map(),meshes=new Map(),owned=new T.Group();owned.name='Official PBR lighting';scene.add(owned);
 const hemisphere=new T.HemisphereLight(0xffdca2,0x514b85,.85);
 const key=new T.DirectionalLight(0xffd092,1.85);key.position.set(-4,8,5);
 const fill=new T.DirectionalLight(0x91baff,.55);fill.position.set(5,4,3);
 const rim=new T.DirectionalLight(0xb29aff,.85);rim.position.set(2,5,-5);
 owned.add(hemisphere,key,key.target,fill,rim);
 key.shadow.camera.left=-9;key.shadow.camera.right=9;key.shadow.camera.top=9;key.shadow.camera.bottom=-9;
 key.shadow.camera.near=.5;key.shadow.camera.far=30;key.shadow.bias=-.0003;key.shadow.normalBias=.035;key.shadow.radius=2;
 const contactGeometry=new T.PlaneGeometry(1.5,1.05);
 const contactMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
  uniforms:{opacity:{value:.25}},vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 vUv; uniform float opacity; void main(){vec2 p=(vUv-.5)*2.;float a=exp(-dot(p,p)*3.)*(1.-smoothstep(.65,1.,length(p)));gl_FragColor=vec4(.09,.07,.12,a*opacity); #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }'.replace('; #include',';\n #include')});
 const contacts=Array.from({length:6},()=>{const m=new T.Mesh(contactGeometry,contactMaterial);m.rotation.x=-Math.PI/2;m.visible=false;m.renderOrder=1;owned.add(m);return m;});
 let config,environment=null,disposed=false;
 function tune(root,character){
  root.traverse(mesh=>{
   if(!mesh.isMesh||meshes.has(mesh))return;
   meshes.set(mesh,{material:mesh.material,cast:mesh.castShadow,receive:mesh.receiveShadow,character});
   const clone=source=>{if(!materials.has(source)){const m=source.clone();m.name=source.name+'_OfficialPBR';if(m.isMeshStandardMaterial)m.envMapIntensity=.55;materials.set(source,m);}return materials.get(source);};
   mesh.material=Array.isArray(mesh.material)?mesh.material.map(clone):clone(mesh.material);
   mesh.castShadow=character&&Boolean(config.shadowMapSize);mesh.receiveShadow=true;
  });
 }
 function setQuality(next){
  config=typeof next==='string'?resolveQuality(next):next;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.92;renderer.outputColorSpace=T.SRGBColorSpace;
  const shadow=Boolean(config.shadowMapSize);
  if(key.shadow.map&&(!shadow||key.shadow.mapSize.x!==config.shadowMapSize)){key.shadow.map.dispose();key.shadow.map=null;}
  renderer.shadowMap.enabled=shadow;renderer.shadowMap.type=T.PCFSoftShadowMap;key.castShadow=shadow;
  if(shadow)key.shadow.mapSize.set(config.shadowMapSize,config.shadowMapSize);
  // Actor movement needs shadow refresh each rendered frame on High; lower tiers
  // remove the target entirely. Only characters cast, limiting draw submissions.
  for(const [mesh,state] of meshes){mesh.castShadow=shadow&&state.character;for(const m of [].concat(mesh.material))m.needsUpdate=true;}
  fill.visible=config.id!=='ultra-low';rim.visible=config.secondaryFX;
  if(config.environment&&!environment)environment=makeEnvironment(renderer);
  scene.environment=config.environment?environment.texture:previous.environment;
  if(!config.environment&&environment){environment.dispose();environment=null;}
  contactMaterial.uniforms.opacity.value=shadow?.14:.25;
 }
 function update(fighters){
  const list=Array.isArray(fighters)?fighters:['hero','zeus','ally1','ally2','enemy1','enemy2'].map(id=>fighters?.[id]);
  contacts.forEach((contact,i)=>{const model=list[i]?.model;contact.visible=Boolean(model?.visible);if(contact.visible){model.getWorldPosition(contact.position);contact.position.y=.018;}});
 }
 function dispose(){
  if(disposed)return;disposed=true;
  for(const [mesh,state] of meshes){mesh.material=state.material;mesh.castShadow=state.cast;mesh.receiveShadow=state.receive;}
  materials.forEach(m=>m.dispose());materials.clear();meshes.clear();
  owned.removeFromParent();key.shadow.dispose();contactGeometry.dispose();contactMaterial.dispose();environment?.dispose();environment=null;
  scene.environment=previous.environment;renderer.toneMapping=previous.toneMapping;renderer.toneMappingExposure=previous.exposure;renderer.outputColorSpace=previous.colorSpace;renderer.shadowMap.enabled=previous.shadows;renderer.shadowMap.type=previous.shadowType;
 }
 setQuality(quality);
 return {characters:root=>tune(root,true),arena:root=>tune(root,false),update,setQuality,render:(s,c)=>renderer.render(s,c),dispose,getStats:()=>({quality:config.id,environment:!!environment,shadowMapSize:config.shadowMapSize,bloom:false})};
}
