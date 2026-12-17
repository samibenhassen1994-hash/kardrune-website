import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {decide} from '../src/adventure-bots.js';

function player(id,x,z,role=3,bot=id!=='human'){
 const p={x,z,hp:100,maxHp:100,attack:30};
 return {id,bot,ready:true,born:0,game:{players:[p],chests:[],boxes:[],level:1,state:'running',loot:{shards:0},free:()=>true},
  ...(bot?{ai:{role,rank:0,evaluate:Infinity,leaveAt:Infinity,exitLead:0}}:{})};
}
test('rival commits to an isolated human, but a treasure hunter is less likely to pursue',()=>{
 const room={random:()=>.65};
 const human=player('human',0,4);
 const rival=player('rival',0,0);
 decide(room,rival,[rival,human],100);
 assert.equal(rival.ai.state,'pvp');
 assert.equal(rival.ai.target,human.id);
 assert.ok(rival.ai.duelUntil>100);
 assert.ok(rival.z>0);
 room.random=()=>.99;
 decide(room,rival,[rival,human],850);
 assert.equal(rival.ai.target,human.id);
 room.random=()=>.65;
 const treasure=player('treasure',0,0,1);
 decide(room,treasure,[treasure,human],100);
 assert.notEqual(treasure.ai.state,'pvp');
});
test('pursuit stays within the arena and avoids allies, claimed rivals, third parties and unsafe fights',()=>{
 const room={random:()=>0};
 function check(customize) {
  const b=player('rival',0,0);
  const target=player('human',0,4);
  const all=[b,target];
  customize(b,target,all);
  decide(room,b,all,100);
  assert.notEqual(b.ai.state,'pvp');
  assert.equal(b.ai.target,null);
 }
 check(b=>{b.game.players[0].z=11;});
 check((_,h)=>{h.game.players[0].z=11;});
 check((b,h)=>{b.group=h.group='party';});
 check((b,h,all)=>{
  const third=player('other',0,6);third.ai.target=h.id;all.push(third);
 });
 check((b,h,all)=>{
  const third=player('other',2,5);all.push(third);
 });
 check(b=>{b.game.players[0].hp=50;});
 check((_,h)=>{h.game.players[0].attack=60;});
 check(b=>{b.ai.exiting=true;});
});
test('an existing pursuit stops immediately once it is no longer safe',()=>{
 const room={random:()=>0}, b=player('rival',0,4), human=player('human',0,8);
 decide(room,b,[b,human],100);
 assert.equal(b.ai.target,human.id);
 human.game.players[0].z=11;
 decide(room,b,[b,human],700);
 assert.equal(b.ai.target,null);
});
