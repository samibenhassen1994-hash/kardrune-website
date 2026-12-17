import test from 'node:test';
import assert from 'node:assert/strict';
import {roomUI} from '../idle_flutter/web/combat3d/territory-social.mjs';

class Element extends EventTarget{
 constructor(){super();this.children=[];this.attrs=new Map();this.dataset={};}
 append(node){this.children.push(node);}
 setAttribute(name,value){this.attrs.set(name,value);}
 find(predicate){return predicate(this)?this:this.children.map(node=>node.find(predicate)).find(Boolean);}
}
function mount(search,storage){
 const doc=new EventTarget();
 doc.body=new Element();doc.activeElement=null;
 doc.createElement=()=>new Element();
 const staticNodes=['bag','loot','network'].map(id=>Object.assign(new Element(),{id}));
 for(const el of staticNodes)doc.body.append(el);
 doc.getElementById=id=>doc.body.find(el=>el.id===id);
 globalThis.document=doc;globalThis.location={search};
 globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
 let resets=0;
 roomUI('it',false,()=>resets++);
 return {gear:doc.getElementById('gear'),network:doc.getElementById('network'),
  debug:doc.body.find(el=>el.textContent==='Debug prestazioni'),
  prefs:doc.body.find(el=>el.className==='prefs'),resets:()=>resets};
}
test('Adventure settings turns the diagnostics HUD on and off and remembers the choice',()=>{
 const storage=new Map();
 let x=mount('',storage);
 assert.equal(x.network.hidden,true);
 x.gear.onclick();
 assert.equal(x.prefs.hidden,false);assert.equal(x.resets(),1);
 assert.equal(x.debug.attrs.get('aria-pressed'),'false');
 x.debug.onclick();
 assert.equal(x.network.hidden,false);
 assert.equal(x.debug.attrs.get('aria-pressed'),'true');
 x=mount('',storage);
 assert.equal(x.network.hidden,false);
 x.debug.onclick();
 assert.equal(x.network.hidden,true);
 assert.equal(mount('',storage).network.hidden,true);
 assert.equal(mount('?diagnostics=1',storage).network.hidden,false);
});
