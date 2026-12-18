import test from 'node:test';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
import {roomUI} from '../idle_flutter/web/combat3d/territory-social.mjs';
globalThis.HTMLElement=class {};
globalThis.customElements={get:()=>false,define:()=>{}};
const {extractionUI}=await import('../idle_flutter/web/combat3d/extraction.mjs');

class Element {
 children=[];style={};dataset={};classList={toggle(){}};
 constructor(tag){this.tag=tag;}
 setAttribute(key,value){this[key]=value;}
 addEventListener(){}
 append(...values){this.children.push(...values);}
}
function desktop(t){
 const bag=new Element('button'),loot=new Element('div');
 const nodes={bag,loot,clock:new Element('div'),extract:new Element('div'),network:new Element('button'),signal:new Element('div')};
 t.mock.method(globalThis,'setTimeout',()=>0);
 for(const [key,value] of Object.entries({Image:Element,location:{search:''},document:{
   body:new Element('body'),createElement:n=>new Element(n),addEventListener(){},getElementById:key=>nodes[key]
 }})){
  const previous=globalThis[key];globalThis[key]=value;
  t.after(()=>{globalThis[key]=previous;});
 }
 return {bag,loot};
}
test('duel toast shows the actual credited amount, distinguishes no credit, and is announced',t=>{
 desktop(t);
 const ui=roomUI('it',true,new Set(),()=>{});
 const notice=document.body.children[0].children[0];
 ui.receive({type:'prize',amount:75});
 assert.match(notice.textContent,/\+75/);
 assert.equal(notice.role,'status');
 ui.receive({type:'prize',amount:60,pendingDuel:60});
 assert.match(notice.textContent,/\+60.*da estrarre/i);
 assert.doesNotMatch(notice.textContent,/✓/);
 ui.receive({type:'prize',amount:0});
 assert.doesNotMatch(notice.textContent,/\+\d/);
 assert.match(notice.textContent,/nessun accredito/i);
 ui.receive({type:'prize',error:true});
 assert.match(notice.textContent,/verifica/i);
});
test('backpack displays confirmed duel shards separately from loot that requires extraction',t=>{
 const {bag,loot}=desktop(t);
 const game={earned:50,remaining:300,loot:{shards:15,green:1,blue:0,red:0}};
 const status=extractionUI('it',['Estrazione','Prova'],{live:{ticket:'test'}},game,()=>{});
 loot.hidden=true;
 bag.onclick();
 const line=loot.children.find(n=>n.className==='duel-earned');
 assert.match(line.textContent,/\+50.*Frammenti/i);
 assert.match(line.textContent,/accreditat/i);
 assert.equal(loot.children[1].children[0].children[1].textContent,65);
 assert.match(line.textContent,/15.*50/);
 status.update(true);
 game.earned=100;
 status.update(true);
 assert.match(line.textContent,/\+100/);
 assert.equal(loot.children[1].children[0].children[1].textContent,115);
});

test('pending duel loot appears immediately but never counts twice',t=>{
 const {bag,loot}=desktop(t);
 const game={earned:0,pendingDuel:60,snapshotPendingDuel:0,loot:{shards:15,green:1,blue:0,red:0}};
 const status=extractionUI('it',['Estrazione','Prova'],{live:{ticket:'test'}},game,()=>{});
 loot.hidden=true;bag.onclick();
 const line=loot.children.find(n=>n.className==='duel-earned');
 const count=()=>loot.children[1].children[0].children[1].textContent;
 assert.equal(count(),75);
 assert.match(line.textContent,/da estrarre: \+60/i);
 assert.doesNotMatch(line.textContent,/già accreditati/i);
 Object.assign(game,{snapshotPendingDuel:60,loot:{...game.loot,shards:75}});
 status.update(true);assert.equal(count(),75);
 game.pendingDuel=105;
 status.update(true);assert.equal(count(),120);
});

test('confirmed prize is applied immediately and queued snapshots cannot roll it back',async t=>{
 const hook=registerHooks({resolve(id,ctx,next){return next(id==='three'?'./three.module.js':id,ctx);}});
 t.after(()=>hook.deregister());
 const {connect}=await import('../idle_flutter/web/combat3d/territory-live.mjs');
 let socket;
 class FakeSocket{constructor(){socket=this;}}
 for(const [key,value] of Object.entries({WebSocket:FakeSocket,addEventListener(){}})){
  const old=globalThis[key];globalThis[key]=value;t.after(()=>{globalThis[key]=old;});
 }
 const game={earned:0,players:[{cooldowns:{}}],events:[],chests:[],move(){},free(){return true;}};
 const ui={bind(){},receive(){}},stats={received(){},packet(){}};
 const link=connect({live:{url:'wss://example.test/adventure',ticket:'test'}},game,{update(){},interpolate(){}},stats,{...ui,update(){}});
 const receive=m=>socket.onmessage({data:JSON.stringify(m)});
 receive({time:1,ack:0,players:[[0,0,100,100]],state:'running',earned:0,opened:[],events:[]});
 receive({type:'prize',amount:50,earned:50});
 receive({type:'prize',amount:60,pendingDuel:60});
 assert.equal(game.pendingDuel,60);
 assert.equal(game.earned,50);
 link.step(0,0,0,0);
 assert.equal(game.pendingDuel,60);
 assert.equal(game.earned,50);
 receive({type:'prize',amount:50,earned:50});
 receive({type:'prize',amount:0,earned:0});
 assert.equal(game.earned,50);
});
