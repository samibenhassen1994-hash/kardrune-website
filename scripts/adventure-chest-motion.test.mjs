import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chestMotionTime} from '../idle_flutter/web/combat3d/chest-motion.mjs';
test('uses the game clock for both practice and multiplayer openings',()=>{
 const opening={start:100};
 assert.equal(chestMotionTime(opening,99.9,2.5),0);
 assert.equal(chestMotionTime(opening,101.25,2.5),1.25);
 assert.equal(chestMotionTime(opening,104,2.5),2.5);
 assert.equal(chestMotionTime(null,102,2.5),null);
 assert.equal(chestMotionTime({start:NaN},102,2.5),null);
});
test('motion-only asset matches deployment and the retargeter format',()=>{
 const a='idle_flutter/web/combat3d/',b='idle/combat3d/';
 for(const name of ['territory.mjs','territory.html','chest-motion.mjs','adventure-chest-open.json']){
  assert.deepEqual(readFileSync(a+name),readFileSync(b+name));
 }
 const m=JSON.parse(readFileSync(a+'adventure-chest-open.json'));
 assert.equal(m.duration,2.5);
 assert.equal(m.times.at(0),0);assert.equal(m.times.at(-1),2.5);
 assert.ok(m.tracks.length>=20&&m.tracks.some(t=>t.bone==='spine'));
 for(const t of m.tracks){assert.equal(t.values.length,(t.constant?1:m.times.length)*4);assert.ok(t.values.every(Number.isFinite));}
 assert.ok(m.hips.some(y=>y<-.05));
 assert.ok(m.hips.every((v,i)=>i%3===1||v===0));
});
test('opening pose lifts the visual root just enough to keep feet and toes above the floor',async()=>{
 const {captureChestFootFloor}=await import('../idle_flutter/web/combat3d/chest-motion.mjs');
 let y=0,mod={leftfoot:0,rightfoot:0,lefttoebase:0,righttoebase:0};
 const root={matrixWorld:{elements:Array(16).fill(0)},updateWorldMatrix(){this.matrixWorld.elements[13]=y;}};
 const rig={bones:new Map(Object.keys(mod).map(key=>[key,{bone:{
  matrixWorld:{elements:Array(16).fill(0)},
  updateWorldMatrix(){this.matrixWorld.elements[13]=y+mod[key]+(key.endsWith('foot')?.1:0);}
 }}]))};
 const lift=captureChestFootFloor(root,rig);
 y=3;
 assert.equal(lift(),0);
 mod.lefttoebase=-.27;mod.rightfoot=-.18;
 assert.ok(Math.abs(lift()-.27)<1e-10);
 y+=.27;
 assert.ok(Math.abs(lift()-.27)<1e-10,'independent of the current visual root lift');
 mod.lefttoebase=mod.rightfoot=.2;
 assert.equal(lift(),0);
 assert.equal(captureChestFootFloor(root,{bones:new Map()})(),0);
});
test('the opening correction uses the shoe surface when it dips below a planted ankle',async()=>{
 const {captureChestFootFloor}=await import('../idle_flutter/web/combat3d/chest-motion.mjs');
 let sole=0;
 const matrixWorld={elements:Array(16).fill(0)};
 const root={position:{x:0,z:0},matrixWorld,updateMatrixWorld(){},updateWorldMatrix(){}};
 const rig={bones:new Map([['leftfoot',{bone:{matrixWorld,updateWorldMatrix(){}}}]])};
 const point={applyMatrix4(){return this;}};
 const soleMesh={isSkinnedMesh:true,geometry:{attributes:{position:{count:1}}},matrixWorld,
  getVertexPosition(_,v){return Object.assign(v,{x:0,y:sole,z:0});}};
 const floor=captureChestFootFloor(root,rig,{traverse(fn){fn(soleMesh);}},point);
 assert.equal(floor(),0);
 sole=-.16;
 assert.ok(floor()>=.16&&floor()<.17);
});
