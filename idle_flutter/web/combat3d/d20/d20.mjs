// Dependency-free D20 logic. Vectors [x,y,z]; quaternions [x,y,z,w]; glTF Y-up.
const UP = [0, 1, 0];
const ID = [0, 0, 0, 1];
const LIMIT = 0x100000000 - (0x100000000 % 20);
const unit = v => { const n = Math.hypot(...v); if (!(n>0) || !Number.isFinite(n)) throw new TypeError('Invalid vector'); return v.map(x=>x/n); };
const dot = (a,b) => a.reduce((s,x,i)=>s+x*b[i],0);
const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
const clamp01 = x => Math.max(0,Math.min(1,x));
const mix = (a,b,t) => a+(b-a)*t;
const smooth = t => t*t*(3-2*t);
function axisAngle(axis, r) { const s=Math.sin(r/2); return [...axis.map(x=>x*s),Math.cos(r/2)]; }
function mul([x,y,z,w],[a,b,c,d]) {return [w*a+x*d+y*c-z*b,w*b-x*c+y*d+z*a,w*c+x*b-y*a+z*d,w*d-x*a-y*b-z*c];}
function rotate(q,v) { const xyz=q.slice(0,3); const t=cross(xyz,v).map(x=>2*x); const c=cross(xyz,t); return v.map((x,i)=>x+q[3]*t[i]+c[i]); }
function align(a,b) {
  const d=dot(a,b);
  if (d<-1+1e-10) return axisAngle(unit(cross(a,Math.abs(a[0])<0.8?[1,0,0]:[0,1,0])),Math.PI);
  return unit([...cross(a,b),1+d]);
}
function slerp(a,b,t) {
  let d=dot(a,b); if (d<0) {d=-d;b=b.map(x=>-x);}
  if (d>.9995) return unit(a.map((x,i)=>mix(x,b[i],t)));
  const theta=Math.acos(Math.min(1,d)), s=Math.sin(theta);
  return unit(a.map((x,i)=>(Math.sin((1-t)*theta)*x+Math.sin(t*theta)*b[i])/s));
}
function secureWord() {
  if (!globalThis.crypto?.getRandomValues) throw new Error('Web Crypto unavailable; pass a secure uint32 source.');
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}
// Uniform 1–20 with rejection sampling (no modulo bias). On multiplayer, call on the server.
export function rollD20(nextUint32=secureWord) {
  for (;;) {
    const x=nextUint32();
    if (!Number.isInteger(x) || x<0 || x>0xffffffff) throw new TypeError('Expected unsigned 32-bit RNG output');
    if (x<LIMIT) return 1+x%20;
  }
}
export function topFace(mapping,quaternion,up=UP) {
  const q=unit(quaternion), axis=unit(up);
  let best=null, score=-Infinity;
  for (const f of mapping.faces) {const d=dot(rotate(q,f.normal),axis);if(d>score){score=d;best=f.number;}}
  return best; // Mid-animation this is geometric, not the authoritative roll result.
}
export function resultQuaternion(mapping,result,yaw=0) {
  if (!Number.isInteger(result) || result<1 || result>20 || !Number.isFinite(yaw)) throw new RangeError('Expected D20 result 1–20 and finite yaw');
  const face=mapping.faces.find(f=>f.number===result);
  if (!face) throw new Error(`No face mapped to ${result}`);
  return unit(mul(axisAngle(UP,yaw),align(unit(face.normal),UP)));
}
// Cosmetic script, not a physics simulation. Times are milliseconds, distances model units.
// toXZ/startXZ are [x,z]; floorY is the tabletop height. scale is uniform.
export function createD20Throw(mapping,{result, durationMs=1100, startQuaternion=ID, startXZ=[-0.85,0.15], toXZ=[0,0], floorY=0, scale=1, yaw=0, spinAxis=[.73,.22,.61], turns=2.65}={}) {
  if (!(durationMs>0 && scale>0) || ![durationMs,scale,floorY,turns,...startXZ,...toXZ].every(Number.isFinite) || startXZ.length!==2 || toXZ.length!==2) throw new RangeError('Invalid animation parameters');
  const from=unit(startQuaternion), axis=unit(spinAxis), end=resultQuaternion(mapping,result,yaw);
  const split=.76, full=turns*2*Math.PI;
  const spinAt=t=>unit(mul(axisAngle(axis,full*(1-Math.pow(1-t,2))),from));
  const pre=spinAt(split);
  function sample(elapsedMs) {
    if (!Number.isFinite(elapsedMs)) throw new RangeError('Expected finite elapsed milliseconds');
    const t=clamp01(elapsedMs/durationMs);
    const quaternion=t>=1?[...end]:t<=split?spinAt(t):slerp(pre,end,smooth((t-split)/(1-split)));
    const travel=1-Math.pow(1-t,2.5);
    const lift=scale*(t<.52 ? .61*Math.sin(Math.PI*(.17+.83*t/.52))*(1-.36*t/.52) : t<.76?.12*Math.sin(Math.PI*(t-.52)/.24):0);
    const support=Math.min(...mapping.vertices.map(v=>rotate(quaternion,v)[1]));
    return {quaternion,position:[mix(startXZ[0],toXZ[0],travel),floorY-scale*support+Math.max(0,lift),mix(startXZ[1],toXZ[1],travel)],done:t>=1,result};
  }
  return {result,durationMs,sample};
}
