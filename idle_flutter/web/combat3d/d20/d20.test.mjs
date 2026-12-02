import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { rollD20, resultQuaternion, topFace, createD20Throw } from './d20.mjs';
const mapping = JSON.parse(readFileSync(new URL('./d20-faces.json',import.meta.url)));
const model = readFileSync(new URL(`./${mapping.model}`,import.meta.url));
const expected = Array.from({length:20},(_,i)=>i+1);
function approximate(a,b,eps=1e-7){ assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`); }
function rotatedY([x,y,z,w],[a,b,c]){return 2*(x*y+z*w)*a+(1-2*(x*x+z*z))*b+2*(y*z-x*w)*c;}

test('mapping belongs to this GLB and has complete opposite pairs',()=>{
 assert.equal(createHash('sha256').update(model).digest('hex'),mapping.sha256);
 const g=JSON.parse(model.subarray(20,20+model.readUInt32LE(12)));
 const node=g.nodes.find(n=>n.name===mapping.meshNode);
 assert.deepEqual(mapping.faces.map(f=>f.number),expected);
 assert.equal(mapping.vertices.length,12);
 for(const f of mapping.faces){
  assert.equal(f.number+f.opposite,21); assert.equal(f.triangleIndex,f.number-1);
  assert.deepEqual(f.normal,node.extras.faceNormalsByNumber[f.triangleIndex]);
 }
});

test('all 20 rolls, uint32 rejection boundary, secure RNG source',()=>{
 assert.deepEqual(expected.map(x=>rollD20(()=>x-1)),expected);
 let samples=[4294967295,4294967280,4294967279];assert.equal(rollD20(()=>samples.shift()),20);assert.equal(samples.length,0);
 assert.throws(()=>rollD20(()=>-1),TypeError);
 for(let i=0;i<20;i++){let v=rollD20(()=>randomBytes(4).readUInt32LE(0)); assert.ok(v>=1&&v<=20);}
});

test('all 20 results face up, including the 180-degree rotation, and sit on the plane',()=>{
 for(const result of expected){
  const q=resultQuaternion(mapping,result,0.47);assert.equal(topFace(mapping,q),result);
  approximate(rotatedY(q,mapping.faces[result-1].normal),1);
  const floorY=-.21, scale=.63;
  const run=createD20Throw(mapping,{result,floorY,scale,yaw:0.47,toXZ:[.6,.3]});
  for(let ms=0;ms<=run.durationMs;ms+=10){
   const p=run.sample(ms);approximate(Math.hypot(...p.quaternion),1); assert.equal(p.result,result);
   const bottomY=Math.min(...mapping.vertices.map(v=>rotatedY(p.quaternion,v)*scale+p.position[1]));
   assert.ok(bottomY>=floorY-1e-7);
  }
  const p=run.sample(run.durationMs); assert.equal(p.done,true);assert.equal(topFace(mapping,p.quaternion),result);
  assert.equal(p.position[0],.6);assert.equal(p.position[2],.3);
  const bottom=mapping.faces[20-result];
  for(const i of bottom.vertexIndices) approximate(rotatedY(p.quaternion,mapping.vertices[i])*scale+p.position[1],floorY);
  assert.deepEqual(run.sample(run.durationMs+100),p);
 }
});
