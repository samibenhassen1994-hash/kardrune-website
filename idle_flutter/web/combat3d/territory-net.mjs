// Positions remain server-owned. Only the local hero runs ahead of snapshots.
export function prediction(game){
 const p=game.players[0],history=[];
 let sequence=0,ack=0,ex=0,ez=0,lastPacket=-Infinity;
 function move(x,z,seconds){
  while(seconds>0){
   const dt=Math.min(1/60,seconds);
   game.move(x,z,dt);seconds-=dt;
  }
 }
 return {
  command(x,z,now){
   const last=history.at(-1),moving=!!(x||z);
   if(!moving&&!(last?.x||last?.z))return;
   if(moving&&(last?.x||last?.z)){
    const gap=now-last.sent;
    if(gap<125||(gap<1000&&Math.hypot(x-last.x,z-last.z)<.18))return;
   }
   const cmd={type:'move',x,z,seq:++sequence,sent:now};
   history.push(cmd);
   if(history.length>48)history.shift();
   return {type:'move',x,z,seq:sequence};
  },
  reconcile(data,now){
   const [x,z]=data.players[0];
   lastPacket=now;
   if(data.ack<ack)return;
   ack=data.ack??0;
   while(history.length>1&&history[1].seq<=ack)history.shift();
   const oldX=p.x,oldZ=p.z;
   p.x=x;p.z=z;
   // Replay only the portion of local input the server has not simulated.
   for(let i=0;i<history.length;i++){
    const c=history[i],end=history[i+1]?.sent??now;
    const start=Math.max(now-350,c.sent+(c.seq===ack?data.consumedMs||0:0));
    if(end>start&&(c.x||c.z))move(c.x,c.z,(end-start)/1000);
   }
   ex=p.x-oldX;ez=p.z-oldZ;
   if(Math.hypot(ex,ez)>1.25||data.state!=='running'){p.x=x;p.z=z;ex=ez=0;}
   else {p.x=oldX;p.z=oldZ;}
  },
  step(x,z,dt,now){
   if(now-lastPacket>350)return;
   const k=1-Math.exp(-12*dt);
   const cx=Math.abs(ex)<.001?ex:ex*k,cz=Math.abs(ez)<.001?ez:ez*k;
   if(game.free(p.x+cx,p.z+cz)){p.x+=cx;p.z+=cz;}
   ex-=cx;ez-=cz;
   if(x||z)move(x,z,dt);
  }
 };
}

// Buffer one to two network ticks. Change playback rate slightly instead of
// restarting easing on every packet. Never extrapolate remote combat events.
export function timeline(){
 const frames=[];
 let time,applied;
 return {
  push(frame){
   if(frames.length&&frame.time<frames.at(-1).time)return;
   frames.push(frame);
   if(frames.length>32)frames.shift();
  },
  sample(dt,apply){
   if(!frames.length)return;
   const last=frames.at(-1);
   if(time===undefined)time=frames[0].time;
   const gap=last.time-time;
   if(gap>.45||last.state!=='running')time=last.time;
   else time=Math.min(last.time,time+dt*Math.max(.9,Math.min(1.1,1+(gap-.08)*1.5)));
   while(frames.length>1&&frames[1].time<=time){
    if(applied!==frames[0])apply(frames[0]);
    frames.shift();
   }
   const a=frames[0],b=frames[1]||a;
   if(applied!==a){apply(a);applied=a;}
   return {time,a,b,t:b===a?0:Math.max(0,Math.min(1,(time-a.time)/(b.time-a.time)))};
  }
 };
}

export function diagnostics(button){
 let count=0,start=performance.now(),packets=0,previous=0,jitter=0,ping=null,pong=0;
 let sent=0,received=0,expanded=false;
 button.onclick=()=>{expanded=!expanded;button.setAttribute('aria-expanded',String(expanded));};
 return {
  sent(){sent++;},received(){received++;},
  packet(now){
   packets++;
   if(previous)jitter+=.15*(Math.abs(now-previous-50)-jitter);
   previous=now;
  },
  pong(ms,now){ping=Math.round(ms);pong=now;},
  render(now,live){
   count++;
   if(now-start<1000)return;
   const seconds=(now-start)/1000;
   const rtt=live&&pong&&now-pong<12000?ping+' ms':'—';
   button.textContent=Math.round(count/seconds)+' FPS · '+rtt+
    (live?'\nWS ↑'+(sent/seconds).toFixed(1)+' ↓'+(received/seconds).toFixed(1)+'/s':'')+
    (expanded?'\n'+(live?Math.round(packets/seconds)+' Hz · Jitter '+Math.round(jitter)+' ms':'Offline'):'');
   button.style.color=live&&now-previous>500?'#ffad82':'#a8ffe1';
   start=now;sent=received=packets=count=0;
  }
 };
}
