import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../idle_flutter/web/boot-loading.js',import.meta.url),'utf8');
function boot(language='it',languages=[language],saved=language) {
 const elements=new Map(['kr-loading','kr-loading-text','kr-retry','kr-load-progress','kr-loading-percent'].map(id=>[id,{style:{},hidden:true,removed:false,remove(){this.removed=true;},addEventListener(type,fn){this[type]=fn;}}]));
 const events={},timers=new Map();let next=0,reloads=0;
 const window={addEventListener:(type,fn)=>events[type]=fn};
 runInNewContext(source,{window,document:{getElementById:id=>elements.get(id)},navigator:{language,languages},localStorage:{getItem:()=>saved},location:{reload:()=>reloads++},setTimeout:(fn,ms)=>{timers.set(++next,{fn,ms});return next;},clearTimeout:id=>timers.delete(id)});
 return {elements,events,timers,window,reloads:()=>reloads};
}
test('loading is localized and stays until first Flutter frame, then fades',()=>{
 for(const lang of ['en','it','es','ja','ko','zh','de']) {
  const b=boot(lang),root=b.elements.get('kr-loading');
  assert.ok(b.elements.get('kr-loading-text').textContent);
  assert.equal(root.removed,false);
  b.events['flutter-first-frame']();
  assert.equal(root.style.opacity,'0');
  assert.equal(b.elements.get('kr-load-progress').value,100);
  assert.equal(b.elements.get('kr-loading-percent').textContent,'100%');
  assert.equal([...b.timers.values()].some(t=>t.ms===20000),false);
  [...b.timers.values()].find(t=>t.ms===220).fn();
  assert.equal(root.removed,true);
 }
});
test('slow or failed startup offers retry without exposing a blank game',()=>{
 const b=boot(),root=b.elements.get('kr-loading');
 [...b.timers.values()].find(t=>t.ms===20000).fn();
 assert.equal(root.removed,false);
 assert.equal(b.elements.get('kr-retry').hidden,false);
 b.elements.get('kr-retry').click();assert.equal(b.reloads(),1);
 b.events['flutter-first-frame']();assert.equal(root.style.opacity,'0');
 b.window.kardruneLoadingError();assert.equal(root.style.opacity,'0');
});

test('installed legacy landing redirects before content while browsers keep install page',()=>{
 const html=readFileSync(new URL('../idle.html',import.meta.url),'utf8');
 const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 for(const standalone of [false,true]) {
  let redirected=null;const style={};
  runInNewContext(script,{navigator:{standalone},matchMedia:()=>({matches:false}),document:{documentElement:{style}},location:{replace:url=>redirected=url}});
  assert.equal(redirected,standalone?'/idle/':null);
  assert.equal(style.visibility,standalone?'hidden':undefined);
 }
 assert.ok(html.indexOf('location.replace')<html.indexOf('<body'));
});
test('desktop loading has same dimensions as game frame',()=>{
 const html=readFileSync(new URL('../idle_flutter/web/index.html',import.meta.url),'utf8');
 assert.match(html,/@media \(min-width:900px\) \{ #kr-loading/);
 assert.match(html,/width:430px; height:min\(100dvh,780px\)/);
 assert.equal((html.match(/id="idle-game-frame"/g)||[]).length,1);
});

test('loading follows supported browser preference unless the player saved a language',()=> {
 for (const [preferences,saved,expected] of [
  [['fr-FR','de-DE'],null,'Wird geladen...'],
  [['ja-JP'],'IT_it','Caricamento...'],
  [['fr-FR'],'xx','Loading...'],
 ]) assert.equal(boot(preferences[0],preferences,saved).elements.get('kr-loading-text').textContent,expected);
});
