import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const readWeb=(file)=>read('idle_flutter/web/combat3d/'+file);

test('the Adventure profile shows the original name without a robot decoration',()=>{
 const js=readWeb('territory-social.mjs');
 assert.doesNotMatch(js,/🤖/);
 assert.match(js,/el\(detail,'strong',row\.name\+/);
 assert.match(js,/p\.name\+' · '/);
});

test('the champion values use the game’s red attack, violet crit and blue HP palette',()=>{
 const css=readWeb('champion.css'), html=readWeb('champion.html');
 for(const [stat,primary] of [['atk','#ff8d97'],['crit','#d3a5f2'],['hp','#8bcaff']]){
  assert.ok(html.includes('data-field="champion-'+stat+'"'));
  const selector='[data-field="champion-'+stat+'"]';
  const rules=css.matchAll(/([^{}]+)\{([^{}]*)\}/g);
  assert.ok([...rules].some(([,sel,body])=>sel.includes(selector)&&body.includes('color:'+primary)),stat);
 }
});

test('public assets mirror source and the new UI assets are cache-busted',()=>{
 for(const file of ['champion.css','champion.html','territory.html','territory.mjs','territory-social.mjs'])
  assert.equal(read('idle/combat3d/'+file),readWeb(file),file);
 for(const [file,asset,floor] of [['champion.html','champion.css',24],['territory.html','territory.mjs',43],['territory.mjs','territory-social.mjs',27]]){
  const suffix=readWeb(file).split(asset+'?v=')[1];
  assert.ok(Number(suffix?.match(/^\d+(?=["'])/)?.[0])>=floor,asset);
 }
});
