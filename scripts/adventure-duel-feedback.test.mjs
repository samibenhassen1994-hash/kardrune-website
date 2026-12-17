import test from 'node:test';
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
 assert.equal(loot.children[1].children[0].children[1].textContent,15);
 game.earned=100;
 status.update(true);
 assert.match(line.textContent,/\+100/);
});
