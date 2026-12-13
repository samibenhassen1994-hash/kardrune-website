import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../idle_flutter/web/combat3d/vendor/three.module.js';
import {battleTargets} from '../idle_flutter/web/combat3d/battle-targets.mjs';
import {battleLabels} from '../idle_flutter/web/combat3d/battle-labels.mjs';

test('3D targeting selects either side, ignores drag, pinch, KO and disposal',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,375/660,.1,100);
 camera.position.set(0,9,20);camera.lookAt(0,1,0);camera.updateMatrixWorld();
 const canvas=new EventTarget(),slots=[0,1,2,3,4,5],picked=[];
 canvas.getBoundingClientRect=()=>({left:0,top:38,width:375,height:660});
 const fighters=slots.map(i=>({model:{position:new T.Vector3(i<3?-2:2,0,(i%3-1)*3.6)}}));
 const rings=battleTargets({scene,camera,renderer:{domElement:canvas},fighters},slots,slots.map(()=>({height:2})),slots.map(i=>({click:()=>picked.push(i)})));
 const team=slots.map(i=>({hp:i===5?0:100,nextTarget:3}));
 rings.update(team,0);
 assert.equal(scene.children.filter(m=>m.visible).length,7);
 function tap(i,mode){
  const pos=fighters[i].model.position.clone().setY(1).project(camera);
  const event=(type,props={})=>canvas.dispatchEvent(Object.assign(new Event(type),{isPrimary:true,button:0,pointerId:1,clientX:(1+pos.x)*187.5,clientY:38+(1-pos.y)*330},props));
  event('pointerdown');
  if(mode==='drag')event('pointermove',{clientX:-50});
  if(mode==='pinch')event('pointerdown',{isPrimary:false,pointerId:2});
  event('pointerup');
 }
 tap(1);tap(4);tap(5);tap(2,'drag');tap(0,'pinch');
 rings.dispose();tap(3);
 assert.deepEqual(picked,[1,4]);assert.equal(scene.children.length,0);
});
test('all seven battle locales have complete controls',()=>{
 const names=new Set();
 for(const lang of ['en','it','es','de','ja','ko','zh']){
  const labels=battleLabels(lang);names.add(labels.settings);
  assert.ok(Object.values(labels).every(v=>v?.trim()));
 }
 assert.equal(names.size,7);
});
