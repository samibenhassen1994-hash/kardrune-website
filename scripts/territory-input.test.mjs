import test from 'node:test';
import assert from 'node:assert/strict';
import {prediction} from '../idle_flutter/web/combat3d/territory-net.mjs';
import {bindMovementInput} from '../idle_flutter/web/combat3d/territory-input.mjs';

function fixture(onStop=()=>{}){
 const frame=new EventTarget(),doc=new EventTarget(),pad=new EventTarget();
 doc.hidden=false;
 let captured,stops=0,skills=0;
 const stick={style:{}};
 pad.getBoundingClientRect=()=>({left:0,top:0,width:100,height:100});
 pad.setPointerCapture=id=>{captured=id;};
 pad.hasPointerCapture=id=>captured===id;
 pad.releasePointerCapture=()=>{captured=undefined;};
 const input=bindMovementInput({frame,doc,pad,stick,stop:()=>{stops++;onStop();},skill:()=>skills++});
 function dispatch(target,type,props={}){
  const event=Object.assign(new Event(type,{cancelable:true}),props);
  target.dispatchEvent(event);return event;
 }
 const press=()=>dispatch(pad,'pointerdown',{pointerId:1,clientX:50,clientY:20,button:0,pointerType:'touch'});
 return {frame,doc,pad,stick,input,dispatch,press,stats:()=>({stops,skills,captured})};
}
test('releasing over another element stops movement even if the pad misses pointerup',()=>{
 const f=fixture();f.press();
 assert.deepEqual(f.input.vector(),[0,1]);
 f.dispatch(f.frame,'pointerup',{pointerId:99});
 assert.deepEqual(f.input.vector(),[0,1]);
 f.dispatch(f.frame,'pointerup',{pointerId:1});
 assert.deepEqual(f.input.vector(),[0,0]);assert.equal(f.stick.style.transform,'none');
 assert.deepEqual(f.stats(),{stops:1,skills:0,captured:undefined});
});
test('pointer loss, blur, background and settings abort held input and send stop',()=>{
 for(const [target,event] of [['pad','lostpointercapture'],['frame','blur'],['doc','visibilitychange'],['frame','pagehide'],[null,null]]){
  const f=fixture();f.press();f.doc.hidden=true;
  if(target)f.dispatch(f[target],event,{pointerId:1});
  else f.input.reset();
  assert.deepEqual(f.input.vector(),[0,0]);assert.equal(f.stats().stops,1);
 }
});
test('keyboard filtering ignores form controls and stale repeats after a reset',()=>{
 const f=fixture();
 f.dispatch(f.frame,'keydown',{code:'KeyW'});
 assert.deepEqual(f.input.vector(),[0,1]);
 f.dispatch(f.frame,'blur');
 f.dispatch(f.frame,'keydown',{code:'KeyW',repeat:true});
 assert.deepEqual(f.input.vector(),[0,0]);
 f.dispatch(f.frame,'keydown',{code:'KeyW',composedPath:()=>[{closest:()=>true}]});
 assert.deepEqual(f.input.vector(),[0,0]);
 f.dispatch(f.frame,'keydown',{code:'KeyW'});
 f.dispatch(f.frame,'keydown',{code:'Space'});
 f.dispatch(f.frame,'keydown',{code:'Space',repeat:true});
 assert.equal(f.stats().skills,1);
 f.dispatch(f.frame,'keyup',{code:'KeyW'});
 assert.deepEqual(f.input.vector(),[0,0]);assert.equal(f.stats().stops,2);
});


test('background flushes a sequenced neutral command before another frame runs',()=>{
 const client=prediction({players:[{}]});
 const wire=[];
 const f=fixture(()=>wire.push(client.command(0,0,20)));
 f.press();wire.push(client.command(...f.input.vector(),10));
 f.doc.hidden=true;
 f.dispatch(f.doc,'visibilitychange');
 assert.deepEqual(wire,[{type:'move',x:0,z:1,seq:1},{type:'move',x:0,z:0,seq:2}]);
 assert.equal(client.command(...f.input.vector(),21),undefined);
});
