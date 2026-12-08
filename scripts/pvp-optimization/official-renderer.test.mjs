import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../idle_flutter/web/combat3d/vendor/three.module.js';
import {createOfficialRenderer} from '../../idle_flutter/web/combat3d/official-renderer.mjs';
import {QUALITY_PRESETS} from '../../idle_flutter/web/combat3d/rendering-quality.mjs';
test('PBR maps/properties survive styling; disposal restores assets and scene',()=>{
 const scene=new T.Scene(),fog=new T.Fog(0x123456,1,100);scene.fog=fog;
 const renderer={shadowMap:{enabled:false,type:T.PCFShadowMap},toneMapping:0,toneMappingExposure:1,outputColorSpace:T.SRGBColorSpace,render(){}};
 const source=new T.MeshPhysicalMaterial({color:0x3388cc,metalness:.7,roughness:.2,clearcoat:.4});source.normalMap=new T.Texture();
 const mesh=new T.Mesh(new T.BoxGeometry(),source);scene.add(mesh);
 const art=createOfficialRenderer(renderer,scene,{quality:QUALITY_PRESETS.low});art.characters(mesh);
 assert.notEqual(mesh.material,source);assert.equal(mesh.material.normalMap,source.normalMap);
 assert.equal(mesh.material.metalness,.7);assert.equal(mesh.material.clearcoat,.4);
 assert.equal(mesh.material.color.getHex(),source.color.getHex());assert.equal(scene.fog,fog);
 assert.equal(renderer.shadowMap.enabled,false);art.dispose();art.dispose();
 assert.equal(mesh.material,source);assert.equal(scene.children.length,1);
});
test('quality changes disable casting and release shadow target without disposing shared textures',()=>{
 const scene=new T.Scene();const renderer={shadowMap:{enabled:false,type:T.PCFShadowMap},toneMapping:0,toneMappingExposure:1,outputColorSpace:T.SRGBColorSpace,render(){}};
 const source=new T.MeshStandardMaterial(),texture=new T.Texture();source.map=texture;let textureDisposals=0;texture.addEventListener('dispose',()=>textureDisposals++);
 const mesh=new T.Mesh(new T.BoxGeometry(),source);scene.add(mesh);
 const art=createOfficialRenderer(renderer,scene,{quality:QUALITY_PRESETS.low});art.characters(mesh);
 art.setQuality({...QUALITY_PRESETS.high,environment:false});assert.equal(mesh.castShadow,true);assert.equal(renderer.shadowMap.enabled,true);
 const key=scene.children.find(x=>x.name==='Official PBR lighting').children.find(x=>x.isDirectionalLight&&x.castShadow);
 let releases=0;key.shadow.map={dispose(){releases++;}};
 art.setQuality(QUALITY_PRESETS.low);assert.equal(mesh.castShadow,false);assert.equal(releases,1);
 art.dispose();assert.equal(textureDisposals,0);
});
