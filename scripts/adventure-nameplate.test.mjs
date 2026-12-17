import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {peerVitals} from '../idle_flutter/web/combat3d/territory-nameplate.mjs';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('nameplate normalizes a real peer snapshot without altering HP or level',()=>{
 assert.deepEqual(peerVitals([48,240,7,30,8,true,false]),{hp:48,max:240,level:7,ratio:.2,tone:'low'});
 assert.equal(peerVitals([340,340,3]).tone,'full');
 assert.equal(peerVitals([120,240,1]).tone,'mid');
 assert.equal(peerVitals([999,240,3]).ratio,1);
 assert.equal(peerVitals([0,240,3]).ratio,0);
 assert.equal(peerVitals(undefined),null);
 assert.equal(peerVitals([50,0,1]),null);
});

test('the Adventure draws the plate above the model, with the public version in sync',()=>{
 const source=read('idle_flutter/web/combat3d/territory-live.mjs');
 assert.match(source,/point\.set\(pos\.x,2,pos\.z\)\.project\(camera\)/);
 assert.match(source,/p\.plate\.update\(name,info\?\.profile,caption\)/);
 assert.match(source,/territory-nameplate\.mjs\?v=1/);
 for(const f of ['territory.html','territory.mjs','territory-live.mjs','territory-nameplate.mjs'])
  assert.equal(read('idle/combat3d/'+f),read('idle_flutter/web/combat3d/'+f));
});
