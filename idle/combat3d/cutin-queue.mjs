// One banner at a time, with a clear interval between two skill announcements.
export function createCutinQueue(){
 let current=null,nextAt=0;const pending=[];
 return {
  enqueue(i,time){if(pending.length<2)pending.push({i,requested:time});},
  update(time){if(current&&time>=current.time+.8){nextAt=current.time+.95;current=null;}if(!current&&time>=nextAt&&pending.length){const entry=pending.shift();current={...entry,time};}return current;},
  reset(){current=null;nextAt=0;pending.length=0;}
 };
}
