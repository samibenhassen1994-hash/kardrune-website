import test from 'node:test';
import assert from 'node:assert/strict';
import {prediction,timeline,diagnostics} from '../idle_flutter/web/combat3d/territory-net.mjs';

test('movement edges immediate, idle silent, turns capped and straight heartbeat 1 Hz',()=>{
 const p=prediction({players:[{}]});
 assert.equal(p.command(0,0,0),undefined);
 assert.ok(p.command(1,0,1));
 assert.equal(p.command(0,1,100),undefined);
 assert.ok(p.command(0,1,126));
 assert.equal(p.command(.05,.99,300),undefined);
 assert.ok(p.command(0,1,1126));
 assert.ok(p.command(0,0,1127));
 assert.equal(p.command(0,0,10000),undefined);
});
test('replay only unconsumed movement and interpolate remote positions',()=>{
 const hero={x:0,z:0};
 const p=prediction({players:[hero],free:()=>true,move:(x,z,dt)=>hero.x+=x*dt});
 p.command(1,0,0);
 p.reconcile({players:[[.9,0]],ack:1,consumedMs:900,state:'running'},1000);
 p.step(0,0,1,1000);
 assert.ok(Math.abs(hero.x-1)<.001);
 const buffer=timeline();
 for(const time of [0,.05,.1])buffer.push({time,state:'running'});
 const sample=buffer.sample(.025,()=>{});
 assert.ok(sample.t>.45&&sample.t<.55);
});
test('diagnostics count all WS frames separately from game updates',()=>{
 const button={style:{}},d=diagnostics(button);
 d.sent();d.received();d.received();d.render(performance.now()+1001,true);
 assert.match(button.textContent,/WS ↑1.0 ↓2.0/);
});
