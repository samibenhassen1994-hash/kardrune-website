// Dardo Runico: rendering only. KardRune owns targeting, hit detection and damage.
// World positions are metres, target is a visual hit point. Reuse one instance per active cast.
export const TIMING = Object.freeze({ release: .48, impact: 1.03, end: 1.68 });
export function createRuneBolt(T, parent, { color = '#35d5f5', accent = '#b49aff' } = {}) {
  const root = new T.Group(); root.name = 'Dardo Runico VFX'; root.visible = false; parent.add(root);
  const energy = new T.Color(color), secondary = new T.Color(accent), pale = new T.Color('#edfbff');
  const geo = new Set(), mats = new Set();
  const register = g => (geo.add(g),g);
  function material(c,opacity,glow=true) {
    const m = new T.MeshBasicMaterial({color:c,transparent:glow||opacity<1,opacity,depthWrite:false,side:T.DoubleSide,blending:glow?T.AdditiveBlending:T.NormalBlending,toneMapped:false}); mats.add(m); return m;
  }
  function piece(p,g,m,order=1) { const o=new T.Mesh(g,m); o.renderOrder=order; p.add(o); return o; }
  const charge = new T.Group(), shot = new T.Group(), hit = new T.Group(); root.add(charge,shot,hit);
  const sealPivot=new T.Group(); sealPivot.rotation.y=-.53; charge.add(sealPivot); const glyphRoot=new T.Group(); sealPivot.add(glyphRoot);
  function ribbon(g,a,b,w) { const dx=b[0]-a[0],dy=b[1]-a[1],v=w/Math.hypot(dx,dy)*.5, x=-dy*v,y=dx*v; g.push(a[0]+x,a[1]+y,0,a[0]-x,a[1]-y,0,b[0]+x,b[1]+y,0,b[0]+x,b[1]+y,0,a[0]-x,a[1]-y,0,b[0]-x,b[1]-y,0); }
  const runes=[];
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4, cs=Math.cos(a), sn=Math.sin(a), r=.55, p=(x,y)=>[(r+x)*cs-y*sn,(r+x)*sn+y*cs];
    ribbon(runes,p(-.065,-.035),p(.067,.01),.017);ribbon(runes,p(.067,.01),p(-.02,.075),.017);if(i%2===0)ribbon(runes,p(.067,.01),p(.068,-.058),.014);
  }
  const rg=register(new T.BufferGeometry()); rg.setAttribute('position',new T.Float32BufferAttribute(runes,3));
  const seal=piece(glyphRoot,rg,material(pale,.92),4);
  const ring=register(new T.RingGeometry(.644,.67,64)); const circle=piece(glyphRoot,ring,material(energy,.88),3);
  const ir=piece(glyphRoot,register(new T.RingGeometry(.44,.452,40)),material(secondary,.58),3);
  const halo=piece(glyphRoot,register(new T.RingGeometry(.638,.724,64)),material(energy,.10),2);
  const ico=register(new T.IcosahedronGeometry(1,1));
  const center=piece(charge,ico,material(pale,.98),5); const aura=piece(charge,ico,material(energy,.15),2);
  const orb=piece(shot,ico,material(pale,.98),5); orb.scale.set(.097,.097,.24);
  const shell=piece(shot,ico,material(energy,.25),3); shell.scale.set(.20,.20,.34);
  const cone=register(new T.ConeGeometry(1,1,10,1,true));
  const trail=piece(shot,cone,material(energy,.30),2); trail.rotation.x=-Math.PI/2; // the cone apex faces backward, along -Z
  const trail2=piece(shot,cone,material(secondary,.23),2); trail2.rotation.x=-Math.PI/2;
  const disc=register(new T.RingGeometry(.885,1,56));
  const pulse=piece(hit,disc,material(energy,.9),3); const pulse2=piece(hit,disc,material(secondary,.5),2); pulse2.rotation.z=.33;
  const ground=piece(hit,disc,material(energy,.45),2); ground.rotation.x=-Math.PI/2;
  const flare=piece(hit,ico,material(pale,.83),4);
  const num=28, pv=new Float32Array(num*3);const pg=register(new T.BufferGeometry());pg.setAttribute('position',new T.BufferAttribute(pv,3).setUsage(T.DynamicDrawUsage));
  const pm=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:{value:0},c:{value:energy}},vertexShader:'uniform float t; void main(){vec4 p=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*p;gl_PointSize=clamp((36.0-20.0*t)/max(1.0,-p.z),1.0,12.0);}',fragmentShader:'uniform float t; uniform vec3 c; void main(){float r=length(gl_PointCoord-.5)*2.0; float a=(1.0-smoothstep(.13,1.0,r))*(1.0-t);gl_FragColor=vec4(c,a);}' }); mats.add(pm);
  const particles=new T.Points(pg,pm);particles.frustumCulled=false;particles.renderOrder=6;hit.add(particles);
  const spread=Array.from({length:num},(_,i)=>{const a=i*2.399963, q=(i+.5)/num, r=Math.sqrt(1-(2*q-1)**2);return new T.Vector3(Math.cos(a)*r,2*q-1,Math.sin(a)*r).multiplyScalar(.52+.70*((i*13)%num)/num);});
  let from=new T.Vector3(),to=new T.Vector3(), distance=1, clock=0, playing=false, releaseSent=false, hitSent=false, config={};
  const up=new T.Vector3(0,1,0), fwd=new T.Vector3(0,0,1), aim=new T.Vector3(), tq=new T.Quaternion(), hpos=new T.Vector3();
  const smooth=t=>t*t*(3-2*t), c01=x=>Math.min(1,Math.max(0,x));
  function setPath(a,b) { from.copy(a);to.copy(b);aim.subVectors(to,from);distance=aim.length();if(distance<1e-5)aim.copy(fwd);else aim.multiplyScalar(1/distance);tq.setFromUnitVectors(fwd,aim);charge.position.copy(from);charge.quaternion.copy(tq);shot.quaternion.copy(tq); }
  function seek(time) {
    clock=Math.min(TIMING.end,Math.max(0,time)); const t=clock, A=TIMING;
    root.visible=t<A.end;charge.visible=t<A.release;shot.visible=t>=A.release&&t<A.impact;hit.visible=t>=A.impact&&t<A.end;
    if(charge.visible){const k=smooth(c01(t/A.release));glyphRoot.rotation.z=t*1.55-.57;glyphRoot.position.z=.12;glyphRoot.scale.setScalar(.27+.76*k);const bloom=.026+.106*k;center.scale.setScalar(bloom);aura.scale.setScalar(bloom*(2.2+.23*Math.sin(t*19)));charge.position.copy(from).addScaledVector(aim,.1*k);for(const p of [seal,circle,ir,halo])p.material.opacity=[.90,.90,.62,.13][[seal,circle,ir,halo].indexOf(p)]*(.22+.78*k);}
    if(shot.visible){const p=c01((t-A.release)/(A.impact-A.release));shot.position.lerpVectors(from,to,p); const l=Math.max(.03,Math.min(1.55,distance*p));trail.position.z=-l*.5;trail.scale.set(.19,l,.19);trail2.position.z=-l*.62;trail2.scale.set(.077,l*1.22,.077);shell.rotation.z=p*4;}
    if(hit.visible){const p=c01((t-A.impact)/(A.end-A.impact)),e=1-(1-p)**3;hit.position.copy(to);pulse.quaternion.copy(tq);pulse.rotateY(-.56);pulse2.quaternion.copy(pulse.quaternion);pulse2.rotateZ(.38);pulse2.position.copy(aim).multiplyScalar(-.075);const w=.20+1.34*e; pulse.scale.setScalar(w);pulse2.scale.setScalar(w*.70);ground.position.set(0,(config.groundY??0)-to.y+.025,0);ground.scale.setScalar(.29+1.17*e);pulse.material.opacity=(1-p)**1.65*.87;pulse2.material.opacity=(1-p)**2.2*.73;ground.material.opacity=(1-p)**1.3*.48;flare.scale.setScalar(.34*(1-p)**2+.001);flare.material.opacity=(1-p)**3*.9;
      for(let i=0;i<num;i++){hpos.copy(spread[i]).multiplyScalar(.15+1.45*e);hpos.y-=.24*p*p;pv[i*3]=hpos.x;pv[i*3+1]=hpos.y;pv[i*3+2]=hpos.z;}pg.attributes.position.needsUpdate=true;pm.uniforms.t.value=p;
    }
    return t>=A.end?'Fine':hit.visible?'Impatto':shot.visible?'Volo':'Carica';
  }
  function cast(options) { config=options; setPath(options.from,options.to);playing=true;releaseSent=false;hitSent=false;return seek(0); }
  function update(dt) { if(!playing)return root.visible?'In pausa':'Fine'; const prev=clock;const phase=seek(prev+Math.max(0,dt));if(!releaseSent&&clock>=TIMING.release){releaseSent=true;config.onRelease?.();}if(!hitSent&&clock>=TIMING.impact){hitSent=true;config.onVisualImpact?.();}if(clock>=TIMING.end)playing=false;return phase; }
  function stop() { playing=false;root.visible=false; }
  function dispose() { stop();root.removeFromParent();for(const g of geo)g.dispose();for(const m of mats)m.dispose(); }
  return { root, cast, update, seek, stop, dispose, get time(){return clock;}, get playing(){return playing;} };
}
