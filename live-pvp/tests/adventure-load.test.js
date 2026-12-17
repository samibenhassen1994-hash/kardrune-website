import test from 'node:test';
import assert from 'node:assert/strict';
import {matchAdventure} from '../src/adventure.js';
import {spawn} from '../src/adventure-bots.js';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

test('Adventure 20 Hz, real frame serialization at 1, 8, 10 and 12 seats',t=>{
 t.mock.timers.enable({apis:['Date','setTimeout'],now:100000});
 const old=[globalThis.WebSocketPair,globalThis.Response];
 let bytes=0,frames=0;
 class Socket extends EventTarget{
  accept(){}
  close(){}
  send(data){
   const f=JSON.parse(data);
   if(f.peers){frames++;bytes+=Buffer.byteLength(data);assert.equal(f.peers.length,seats-1);}
  }
 }
 let seats;
 globalThis.WebSocketPair=class{constructor(){this[0]=new Socket();this[1]=new Socket();}};
 globalThis.Response=class{constructor(_,init){this.status=init.status;}};
 try{
  for(seats of [1,8,10,12]){
   const lobby={env:{ADVENTURE_BOTS_ENABLED:seats>1?'true':'false'}};
   const card={hero:'sam',stage:2,attack:60,crit:10,hp:340,skillId:'C1'};
   matchAdventure(lobby,{headers:new Headers({'X-Player':'user','X-Name':'Sam','X-Card':JSON.stringify(card)})});
   const [room]=lobby.rooms;
   for(let i=0;i<30&&room.explorers.size<seats;i++)spawn(room,map,Date.now());
   assert.equal(room.explorers.size,seats);
   const human=room.explorers.get('user');
   human.ws.dispatchEvent(new MessageEvent('message',{data:'{"type":"ready"}'}));
   const cpu=process.cpuUsage(),mem=process.memoryUsage().heapUsed;
   frames=bytes=0;
   for(let i=0;i<80;i++)t.mock.timers.tick(50);
   const usage=process.cpuUsage(cpu);
   console.log({seats,frames,bytesPerSec:bytes/4,cpuMsPerSec:(usage.user+usage.system)/4000,heapDelta:process.memoryUsage().heapUsed-mem});
   assert.equal(frames,80);
   assert.equal(new Set([...room.explorers.values()].map(s=>s.name)).size,seats);
   human.end();
   assert.equal(room.explorers.size,0);
   assert.equal(room.exploreTimer,null);
   assert.equal(lobby.rooms.size,0);
  }
 }finally{[globalThis.WebSocketPair,globalThis.Response]=old;}
});
