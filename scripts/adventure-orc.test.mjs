import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Territory} from '../idle_flutter/web/combat3d/territory-engine.mjs';
import {orcTick,orcType} from '../idle_flutter/web/combat3d/territory-orc.mjs';
const map=JSON.parse(readFileSync('idle_flutter/web/combat3d/kardrune-territorio-hq.json'));
const make=(orcBoss=true)=>new Territory(map,{hero:'sam',stage:1,attack:65,hp:240,crit:0,skillId:'C1',orcBoss});
function setup(id){
 const g=make(),orc=g.players.at(-1),i=g.players.length-1;
 Object.assign(g.players[0],{x:orc.x+.8,z:orc.z});g.partyId=id;return {g,orc,i};
}
test('real map position is clear, legacy sessions have no boss, and standing nearby does not provoke it',()=>{
 assert.ok(make(false).players.every(q=>q.type!==orcType));
 const {g,orc}=setup();assert.equal(orc.level,10);assert.ok(Math.hypot(orc.x,orc.z)>10&&Math.hypot(orc.x,orc.z)<13);assert.ok(g.free(orc.x,orc.z));
 g.partyId=null;const hp=orc.hp;g.advance(2.2);assert.equal(orc.state,'neutral');assert.equal(orc.hp,hp);
 g.useSkill();g.advance(1.4);assert.ok(orc.hp<hp);assert.equal(orc.state,'hunt');
});
test('single strike hits only its target; area strike telegraphs, then hits nearby participants',()=>{
 const {g,orc,i}=setup('a');const b=setup('b').g;b.players[i]=orc;
 orc.contributors=new Set(['a','b']);
 orcTick(g,orc,i,[g,b]);assert.equal(orc.action.kind,'orcSingle');
 g.time=orc.action.impactAt-.05;orcTick(g,orc,i,[g,b]);assert.equal(g.players[0].hp,240);
 g.time+=.1;orcTick(g,orc,i,[g,b]);assert.ok(g.players[0].hp<240);assert.equal(b.players[0].hp,240);
 g.time=orc.action.endAt+.3;orcTick(g,orc,i,[g,b]);assert.equal(orc.action.kind,'orcArea');
 g.time=orc.action.impactAt+.05;orcTick(g,orc,i,[g,b]);assert.ok(b.players[0].hp<240);
});
test('one loot award per active contributor; nonparticipating observers get nothing',()=>{
 const {g,orc,i}=setup('a');const b=setup('b').g,c=setup('c').g;
 orc.contributors=new Set(['a','b']);orc.hp=0;
 for(let f=0;f<3;f++){g.time=f;orcTick(g,orc,i,[g,b,c]);}
 for(const s of [g,b])assert.deepEqual(s.loot,{shards:100,green:0,blue:0,red:1,orcBoss:true});
 assert.equal(c.loot.shards,0);assert.equal(c.loot.red,0);assert.equal(orc.state,'dead');
});
test('live room uses a single Orc and broadcasts the same death; only contributors hold extractable loot',async()=>{
 const {advanceRoom,snapshot}=await import('../live-pvp/src/adventure.js');
 const A=setup('a'),B=setup('b'),C=setup('c');
 const all=[A,B,C].map(({g},i)=>{const id=['a','b','c'][i];g.partyId=null;return {id,game:g};});
 const now=1000,room={};advanceRoom(room,all,now);
 assert.equal(all[0].game.players.at(-1),all[1].game.players.at(-1));
 const q=all[0].game.players.at(-1),index=all[0].game.players.length-1;
 all[0].game.damage(0,index,30);all[1].game.damage(0,index,30);
 all[0].game.damage(0,index,q.hp);
 advanceRoom(room,all,now+90);
 assert.equal(snapshot(all[0].game).players.at(-1)[2],0);
 assert.equal(snapshot(all[0].game).players.at(-1)[8],snapshot(all[1].game).players.at(-1)[8]);
 assert.equal(all[0].game.loot.shards,100);assert.equal(all[1].game.loot.red,1);
 assert.equal(all[2].game.loot.shards,0);
 all[1].game.players[0].hp=0;advanceRoom(room,all,now+160);
 assert.equal(all[1].game.loot.shards,0,'no payment if player dies before extraction');
});
test('runtime GLB has the six agreed clips and fits the Pages file limit',()=>{
 const b=readFileSync('idle_flutter/web/combat3d/orc-warrior.glb'),mirror=readFileSync('idle/combat3d/orc-warrior.glb');
 assert.ok(b.equals(mirror));assert.equal(b.toString('ascii',0,4),'glTF');assert.ok(b.byteLength<25*1024*1024);
 const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
 assert.deepEqual(j.animations.map(a=>a.name).sort(),['Area','Death','Idle','Run','Single','Walk']);
 assert.ok(j.images.some(a=>a.mimeType==='image/webp'));
 assert.ok(j.animations.every(a=>a.channels.length>=24));
});
test('jump and death keep the 3D model over the server hitbox',()=>{
 const b=readFileSync('idle_flutter/web/combat3d/orc-warrior.glb');
 const len=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+len));
 const hips=j.nodes.findIndex(n=>n.name==='Hips');
 for(const name of ['Area','Death']){
  const clip=j.animations.find(a=>a.name===name);
  const channel=clip.channels.find(c=>c.target.node===hips&&c.target.path==='translation');
  const ac=j.accessors[clip.samplers[channel.sampler].output],view=j.bufferViews[ac.bufferView];
  const pos=28+len+(view.byteOffset??0)+(ac.byteOffset??0);
  const rows=Array.from({length:ac.count},(_,i)=>[0,4,8].map(x=>b.readFloatLE(pos+i*(view.byteStride??12)+x)));
  for(const axis of [0,2])assert.ok(Math.max(...rows.map(p=>p[axis]))-Math.min(...rows.map(p=>p[axis]))<20,name+' horizontal root motion');
  if(name==='Area')assert.ok(Math.max(...rows.map(p=>p[1]))-Math.min(...rows.map(p=>p[1]))>100,'vertical jump retained');
 }
});
