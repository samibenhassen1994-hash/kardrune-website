import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../idle_flutter/web/combat3d/vendor/three.module.js';
import {createArenaOrbit} from '../../idle_flutter/web/combat3d/arena-orbit.mjs';
test('drag rotates, wheel zooms and disposed controls stop responding',()=>{
 const canvas=new EventTarget();canvas.style={};canvas.setPointerCapture=()=>{};
 const camera=new T.PerspectiveCamera(34,1,1,100),orbit=createArenaOrbit(canvas,camera,T);
 const send=(type,props)=>{const event=new Event(type,{cancelable:true});Object.assign(event,props);canvas.dispatchEvent(event);};
 orbit.apply();const before=camera.position.clone();
 send('pointerdown',{pointerId:1,clientX:10,clientY:10});send('pointermove',{pointerId:1,clientX:100,clientY:30});orbit.apply();assert.ok(camera.position.distanceTo(before)>1);
 const target=new T.Vector3(.6,1.7,0),radius=camera.position.distanceTo(target);
 send('wheel',{deltaY:-150});orbit.apply();assert.ok(camera.position.distanceTo(target)<radius);
 orbit.dispose();const fixed=camera.position.clone();send('wheel',{deltaY:500});orbit.apply();assert.deepEqual(camera.position.toArray(),fixed.toArray());
});
