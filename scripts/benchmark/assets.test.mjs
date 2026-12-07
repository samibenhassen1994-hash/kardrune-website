import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
const roster=JSON.parse(readFileSync('benchmarks/assets/roster.json'));
test('six shared combatants retain skinning, original baked motions and mobile geometry budget',()=>{
 assert.equal(roster.length,6);
 for(const h of roster){const path=`benchmarks/assets/${h.file}.glb`,b=readFileSync(path),d=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  assert.ok(d.skins?.length,h.hero+' skin');
  for(const name of [h.clip,h.basic.attack,h.basic.hit])assert.ok(d.animations.some(a=>a.name===name),h.hero+' '+name);
  const triangles=d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices].count/3,0);assert.ok(triangles<=15000,h.hero+' triangle budget');
  assert.ok(statSync(path).size<25*1024*1024);
 }
});
test('Unity Web release is complete and under Pages per-file limit',()=>{
 const manifest=JSON.parse(readFileSync('benchmarks/unity-build.json'));
 for(const key of ['loader','dataUrl','frameworkUrl','codeUrl']){const size=statSync('benchmarks/'+manifest[key]).size;assert.ok(size>0&&size<25*1024*1024);}
});
