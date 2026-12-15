/** Cielo di KardRune — ES module, Three.js come dipendenza del gioco.
 * const cielo = createKardruneSky(THREE, scene, { cycleSeconds: 180 });
 * // Nel render loop, dopo aver aggiornato la camera:
 * cielo.update(deltaSeconds, camera);
 * // cielo.setSunset(0..1) per controllare il colore a mano, null per il ciclo.
 * // cielo.dispose() allo scaricamento della scena.
 * Non modifica scene.background, luci, renderer, materiali della mappa o collisioni.
 */
const TAU = Math.PI * 2;
const DAY = ['#bddae1','#d8eff0','#84cae9','#459edc','#297ac9'];
const DUSK = ['#c8a1a0','#f6c6ad','#ecaaaa','#aa9fcf','#606fae'];
const TINT_DAY = '#ffffff', TINT_DUSK = '#f3bea8';
const stops = [-.20, 0, .24, .59, 1];
const clamp = (v, lo = 0, hi = 1) => Math.min(hi,Math.max(lo,v));
const ease = (v) => { v=clamp(v); return v*v*(3-2*v); };
const mod = (v,m) => (v%m+m)%m;

// Quattro sagome: pennellate lunghe, masse più tonde, bordi sfrangiati.
const forms = [
 [[-.35,-.02,.37,.21],[-.13,.15,.31,.34],[.12,.16,.28,.30],[.33,.03,.37,.19],[.58,-.04,.16,.09],[-.66,-.10,.18,.075]],
 [[-.42,-.06,.39,.17],[-.21,.06,.29,.30],[.03,.15,.25,.35],[.26,.06,.29,.23],[.52,-.03,.26,.13]],
 [[-.42,-.08,.40,.12],[-.18,-.01,.32,.17],[.10,.10,.26,.20],[.35,.025,.35,.14],[.66,-.065,.22,.074]],
 [[-.37,-.08,.39,.16],[-.31,.07,.24,.27],[-.09,.10,.28,.37],[.13,.04,.28,.24],[.38,-.035,.33,.14],[.57,-.075,.20,.073]]
];
function cloudAtlas(T) {
 const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=256;
 const ctx=canvas.getContext('2d'), img=ctx.createImageData(512,256), d=img.data;
 for(let j=0;j<256;j++) for(let i=0;i<512;i++){
   const k=(i>=256?1:0)+(j>=128?2:0), x=((i%256)+.5)/128-1, y=1-((j%128)+.5)/64;
   let field=-99, core=-99;
   for(const [cx,cy,rx,ry] of forms[k]){
     const dx=(x-cx)/rx, dy=(y-cy)/ry;
     const s=(1-Math.sqrt(dx*dx+dy*dy))*Math.sqrt(rx*ry);
     const h=Math.max(.10-Math.abs(field-s),0)/.10;
     field=Math.max(field,s)+h*h*.025;
     core=Math.max(core,(1-Math.sqrt((dx+.17)**2+(dy+.42)**2))*ry);
   }
   const grain=Math.sin(x*73+y*83+k)*Math.cos(x*126-y*97)*.006+Math.sin(x*27-y*49+k*2)*.018+Math.sin(x*49+y*129)*.007;
   const fade=ease((.96-Math.abs(x))/.12)*ease((.95-Math.abs(y))/.15);
   const alpha=ease((field+grain+.036)/.071)*fade;
   const shade=clamp(.21+.78*ease((y+.16)/.30)-.23*ease((core+.02)/.12)+grain*2);
   const p=4*(j*512+i);
   d[p]=222+(255-222)*shade; d[p+1]=230+(254-230)*shade; d[p+2]=243+(252-243)*shade; d[p+3]=255*alpha;
 }
 ctx.putImageData(img,0,0);
 const tex=new T.CanvasTexture(canvas); tex.colorSpace=T.SRGBColorSpace; tex.anisotropy=1; return tex;
}
function skyDome(T){
 // Concentra gli anelli dove il gradiente cambia: 560 triangoli per tutta la volta.
 const levels=[-1,-.20,0,.12,.24,.42,.59,.79,1], seg=40, verts=[], idx=[];
 for(const y of levels){const r=Math.sqrt(Math.max(0,1-y*y));for(let j=0;j<seg;j++){const a=j*TAU/seg;verts.push(r*Math.cos(a),y,r*Math.sin(a));}}
 for(let k=0;k<levels.length-1;k++)for(let j=0;j<seg;j++){
   const a=k*seg+j,b=k*seg+(j+1)%seg,c=a+seg,d=b+seg;
   if(k>0)idx.push(a,c,b);
   if(k<levels.length-2)idx.push(b,c,d);
 }
 const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(idx);
 const c=new T.BufferAttribute(new Float32Array(verts.length),3);c.setUsage(T.DynamicDrawUsage);g.setAttribute('color',c);return g;
}
const clouds = [
  [-2.36, .25, .58, .20, 1],[-1.54,.35,.65,.22,0],[-.94,.20,.56,.14,2],[-.42,.43,.78,.25,3],
  [.35,.24,.69,.20,1],[.94,.34,.64,.19,0],[1.48,.17,.64,.13,2],[2.09,.32,.81,.22,3],[2.84,.22,.62,.16,0],
  [-2.06,.70,.59,.20,2],[-.75,.70,.73,.23,2],[.86,.75,.70,.22,2],[2.45,.69,.75,.20,2],
  [-2.90,.07,.50,.10,2],[-.38,.105,.55,.11,2],[1.17,.085,.55,.10,2],[2.51,.115,.68,.11,2]
];
function cloudGeometry(T,count){
 const p=[],uv=[],tri=[];
 for(let i=0;i<count;i++){
   // Evenly choose from the full horizon ring when reducing cloud count.
   const [a,e,w,h,k]=clouds[Math.floor(i*clouds.length/count)];
   const nx=Math.cos(e)*Math.sin(a), nz=-Math.cos(e)*Math.cos(a);
   const basis=[Math.cos(a),0,Math.sin(a)];
   const up=[-Math.sin(e)*Math.sin(a),Math.cos(e),Math.sin(e)*Math.cos(a)];
   const center=[nx*.87,Math.sin(e)*.87,nz*.87];
   const s=.006, u=(k%2)*.5, v=(k<2?.5:0);
   for(const [x,y] of [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]]){
     p.push(...center.map((q,j)=>q+basis[j]*w*x+up[j]*h*y));
     uv.push(u+s+(x+.5)*(.5-2*s),v+s+(y+.5)*(.5-2*s));
   }
   const f=i*4; tri.push(f,f+1,f+2,f,f+2,f+3);
 }
 const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(p,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.setIndex(tri); return g;
}
function decorate(o,order){ o.renderOrder=order; o.frustumCulled=false; o.raycast=()=>{}; return o; }

export function createKardruneSky(T,scene,options={}){
 const cycleSeconds=Math.max(1,Number.isFinite(options.cycleSeconds)?options.cycleSeconds:180);
 const cloudCount=clamp(Math.round(Number.isFinite(options.cloudCount)?options.cloudCount:clouds.length),0,clouds.length);
 const cloudSpeed=Number.isFinite(options.cloudSpeed)?options.cloudSpeed:.0027; // radianti/s
 const phaseStart=mod(Number.isFinite(options.startPhase)?options.startPhase:0,1);
 const radius=Number.isFinite(options.radius)&&options.radius>0?options.radius:null;
 const root=new T.Group(); root.name='KardRune | cielo (solo visivo)'; scene.add(root);
 const domeG=skyDome(T), domeM=new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,depthTest:true,depthWrite:false,toneMapped:false,fog:false});
 root.add(decorate(new T.Mesh(domeG,domeM),1000));
 const sunG=new T.CircleGeometry(1,32), sunM=new T.MeshBasicMaterial({color:'#fffae9',depthWrite:false,toneMapped:false,fog:false});
 const sun=decorate(new T.Mesh(sunG,sunM),1001); root.add(sun);
 let cloudG,cloudM,cloudTex,cloudMesh;
 if(cloudCount){
   cloudG=cloudGeometry(T,cloudCount); cloudTex=cloudAtlas(T);
   cloudM=new T.MeshBasicMaterial({map:cloudTex,transparent:true,opacity:.82,depthWrite:false,toneMapped:false,fog:false});
   cloudMesh=decorate(new T.Mesh(cloudG,cloudM),1002); root.add(cloudMesh);
 }
 const day=DAY.map(s=>new T.Color(s)), dusk=DUSK.map(s=>new T.Color(s));
 const warm=new T.Color('#ffd89c'), glint=new T.Color('#fff2bc');
 const dayCloud=new T.Color(TINT_DAY), duskCloud=new T.Color(TINT_DUSK);
 const daySun=new T.Color('#fffce9'), duskSun=new T.Color('#ffefc7');
 const mixed=stops.map(()=>new T.Color()), rgb=new T.Color(), pos=domeG.attributes.position, colors=domeG.attributes.color;
 const direction=new T.Vector3(), camWorld=new T.Vector3(), forward=new T.Vector3(0,0,1), faceIn=new T.Vector3();
 let elapsed=phaseStart*cycleSeconds, wind=0, hold=null, lastMix=-1, sunset=0, disposed=false;
 function apply(mix){
   lastMix=mix; const az=-1.25+mix*.37, el=.78-.663*mix;
   direction.set(Math.cos(el)*Math.sin(az),Math.sin(el),-Math.cos(el)*Math.cos(az));
   sun.position.copy(direction).multiplyScalar(.94); sun.quaternion.setFromUnitVectors(forward,faceIn.copy(direction).negate()); sun.scale.setScalar(.021+.009*mix); sunM.color.copy(daySun).lerp(duskSun,mix);
   if(cloudM){cloudM.color.copy(dayCloud).lerp(duskCloud,mix); cloudM.opacity=.84-.045*mix;}
   for(let j=0;j<stops.length;j++) mixed[j].copy(day[j]).lerp(dusk[j],mix);
   for(let i=0;i<pos.count;i++){
     const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
     let k=0; while(k<stops.length-2&&y>stops[k+1])k++;
     rgb.copy(mixed[k]).lerp(mixed[k+1],ease((y-stops[k])/(stops[k+1]-stops[k])));
     const f=clamp(x*direction.x+y*direction.y+z*direction.z);
     const flare=Math.pow(f,4)*Math.exp(-Math.abs(y-.12)*3.5)*mix*.59;
     rgb.lerp(warm,flare); rgb.lerp(glint,Math.pow(f,38)*(.17+.20*mix));
     colors.setXYZ(i,rgb.r,rgb.g,rgb.b);
   }
   colors.needsUpdate=true;
 }
 function update(deltaSeconds,camera){
   if(disposed)return;
   const dt=Number.isFinite(deltaSeconds)?Math.max(0,deltaSeconds):0;
   if(hold===null) elapsed=mod(elapsed+dt,cycleSeconds);
   wind=mod(wind+dt*cloudSpeed,TAU);
   const p=elapsed/cycleSeconds;
   // Lunga permanenza di giorno; avvicinamento e ritorno morbidi dal tramonto.
   sunset=hold ?? (ease((p-.27)/.29)*(1-ease((p-.72)/.28)));
   if(Math.abs(sunset-lastMix)>.003||((sunset===0||sunset===1)&&sunset!==lastMix)) apply(sunset);
   if(cloudMesh) cloudMesh.rotation.y=wind;
   if(camera){
     camera.getWorldPosition(camWorld);
     root.position.copy(camWorld);
     const far=Number.isFinite(camera.far)?camera.far:1500;
     root.scale.setScalar(Math.min(radius??far*.97,far*.97));
   }
 }
 function setSunset(amount){
   if(amount!=null&&!Number.isFinite(amount))throw new TypeError('Valore atteso: 0–1 o null');
   hold=amount==null?null:clamp(amount); update(0);
 }
 function dispose(){
   if(disposed)return; disposed=true; root.removeFromParent();
   for(const asset of [domeG,domeM,sunG,sunM,cloudG,cloudM,cloudTex]) asset?.dispose();
 }
 update(0,options.camera);
 return {root,update,setSunset,dispose,get sunset(){return sunset;},get sunDirection(){return direction.clone();}};
}
