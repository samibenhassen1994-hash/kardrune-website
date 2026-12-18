import test from 'node:test';
import assert from 'node:assert/strict';

test('chest reveal uses compact mode, keeps localized labels, and clears quickly after the lid', async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const node=()=>({style:{},children:[],attrs:{},append(...children){this.children.push(...children)},
  setAttribute(name,value){this.attrs[name]=value;},toggleAttribute(name,on){this.attrs[name]=on;}});
 const close=node(),interior=node(),panel=node(),body=node(),visible=[];
 panel.shadowRoot={querySelector:s=>s==='.close'?close:interior};
 panel.show=()=>visible.push(true);panel.hide=()=>visible.push(false);
 const globals={HTMLElement:class{},customElements:{get(){return true;}},Image:class{style={};},
  document:{hidden:false,body,createElement:name=>name==='kardrune-rewards'?panel:node()},addEventListener(){}};
 for(const [key,value] of Object.entries(globals)){
  const prev=globalThis[key];globalThis[key]=value;t.after(()=>{if(prev===undefined)delete globalThis[key];else globalThis[key]=prev;});
 }
 const {chestRewards}=await import('../idle_flutter/web/combat3d/chest-rewards.mjs');
 const rewards=chestRewards('it',null,{play(){}},true),mixer=new EventTarget();
 assert.equal(panel.attrs['compact-chest'],true);
 assert.equal(panel.attrs['reduced-motion'],true);
 assert.equal(interior.attrs['aria-label'],'Bottino del forziere');
 assert.equal(close.attrs['aria-label'],'Chiudi');
 rewards.show({key:'blue',shards:20},mixer);
 t.mock.timers.tick(1000);assert.deepEqual(visible,[]);
 mixer.dispatchEvent(new Event('finished'));
 assert.deepEqual(visible,[true]);
 assert.equal(panel.children[1].children[1].textContent,'+20');
 t.mock.timers.tick(2100);assert.deepEqual(visible,[true]);
 t.mock.timers.tick(400);assert.deepEqual(visible,[true,false]);
 rewards.show({potion:1,shards:15},mixer);
 mixer.dispatchEvent(new Event('finished'));
 const extra=panel.children[2].children;
 assert.equal(extra[0].src,'./pozione-hp-piccola.png');
 assert.equal(extra[1].textContent,'+1');
 assert.equal(extra[2].textContent,'Pozione HP piccola');
 rewards.close();
 rewards.show({key:'green',shards:10},mixer);
 mixer.dispatchEvent(new Event('finished'));
 assert.ok(extra[0].src.endsWith('key_green.webp'));
 assert.equal(extra[2].textContent,'Chiave Officina');
 rewards.close();
 rewards.show({key:'red',shards:200},null);
 assert.equal(visible.at(-1),true);
 assert.equal(panel.children[1].children[1].textContent,'+200');
 assert.ok(extra[0].src.endsWith('key_red.webp'));
 assert.equal(extra[1].textContent,'+1');
 t.mock.timers.tick(2200);assert.equal(visible.at(-1),false);
});
