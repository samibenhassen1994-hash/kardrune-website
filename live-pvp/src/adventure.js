import {Territory} from '../../idle_flutter/web/combat3d/territory-engine.mjs';
import {interact} from '../../idle_flutter/web/combat3d/territory-session.mjs';
import map from '../../idle_flutter/web/combat3d/kardrune-territorio-hq.json' with {type:'json'};

export async function credit(db,id,uid,loot){
 const {shards,green,blue,red}=loot;
 await db.prepare('INSERT INTO adventure_extractions(run_id,uid,shards,green,blue,red,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(run_id) DO NOTHING')
  .bind(id,uid,shards,green,blue,red,Date.now()).run();
}
export function snapshot(g){
 return {time:g.time,level:g.level,xp:g.xp,required:g.required,loot:g.loot,state:g.state,
  opening:g.opening?.start??null,opened:g.chests.map(c=>c.opened),events:g.drain(),
  players:g.players.map(p=>[+p.x.toFixed(3),+p.z.toFixed(3),p.hp,p.maxHp,p.action,p.heading,p.walking,p.state]),cooldown:g.players[0].cooldowns.skill};
}
export function input(s,msg){
 if(!s.ready||s.game.state!=='running')return;
 if(msg.type==='move'&&[msg.x,msg.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)){
  s.x=msg.x;s.z=msg.z;s.moved=Date.now();
 }else if(msg.type==='skill')s.game.useSkill();
 else if(msg.type==='open')interact(s.game);
}
export function joinAdventure(room,request){
 const sessions=room.explorers??=new Map();
 const uid=request.headers.get('X-Player'),card=JSON.parse(request.headers.get('X-Card'));
 if(!uid||!card||sessions.has(uid)||sessions.size>=12)return new Response('Room unavailable',{status:409});
 const [client,ws]=Object.values(new WebSocketPair());
 const game=new Territory(map,card);
 const s={game,ws,x:0,z:0,window:Date.now(),count:0,seen:Date.now(),id:crypto.randomUUID(),hero:card.hero,name:decodeURIComponent(request.headers.get('X-Name')).slice(0,22)};
 sessions.set(uid,s);ws.accept();
 function end(){if(sessions.get(uid)===s)sessions.delete(uid);try{ws.close(1000,'end');}catch{}}
 ws.addEventListener('close',end);ws.addEventListener('error',end);
 ws.addEventListener('message',e=>{
  if(typeof e.data!=='string'||e.data.length>160)return end();
  try{
   const msg=JSON.parse(e.data);s.seen=Date.now();
   if(s.seen-s.window>=1000){s.count=0;s.window=s.seen;}
   if(++s.count>60)return end();
   if(msg.type==='ready'&&!s.ready){s.ready=true;s.last=s.seen;}
   else input(s,msg);
  }catch{end();}
 });
 s.end=end;
 if(!room.exploreTimer)room.exploreTimer=setInterval(()=>{
  if(!sessions.size){clearInterval(room.exploreTimer);room.exploreTimer=null;return;}
  const now=Date.now();
  for(const [key,a] of sessions){
   if(a.paying)continue;
   if(now-a.seen>20000){a.end();continue;}
   if(!a.ready)continue;
   try{
    const g=a.game,dt=Math.min(.2,(now-a.last)/1000);a.last=now;
    if(now-a.moved<500){
     const n=Math.ceil(dt/.025);
     for(let i=0;i<n;i++)g.move(a.x,a.z,dt/n);
    }
    g.advance(dt);
    if(g.state==='extracted'){
     a.paying=true;
     credit(room.env.DB,a.id,key,g.loot).then(()=>a.ws.send(JSON.stringify({...snapshot(g),paid:true})))
      .catch(()=>{try{a.ws.send('{"state":"error"}');}catch{}}).finally(a.end);
     continue;
    }
    const peers=[];
    for(const b of sessions.values())if(b!==a&&b.ready&&b.game.state==='running'){
     const p=b.game.players[0];peers.push([b.id,b.hero,b.name,+p.x.toFixed(2),+p.z.toFixed(2)]);
    }
    a.ws.send(JSON.stringify({...snapshot(g),peers}));
    if(g.state!=='running')a.end();
   }catch{a.end();}
  }
 },100);
 return new Response(null,{status:101,webSocket:client});
}
