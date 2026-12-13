import * as T from './vendor/three.module.js';

// Presentation only: all counters and the MVP index come from the Worker.
export function showTeamResults({summary,scene,camera,stage,fighters,slots,heroes,play,online}){
 const index=summary.mvp,hero=heroes[index],model=fighters[slots[index]].model;
 const panel=document.createElement('section');panel.className='team-results';
 const style=document.createElement('style');style.textContent=`
 .team-results{position:absolute;inset:0;pointer-events:none;color:#ffe4a0;font:13px Georgia;display:flex;flex-direction:column;justify-content:space-between;padding:10px;box-sizing:border-box}
 .has-result-footer .team-results{padding-bottom:100px}.has-result-footer .team-stats{max-height:42%}
 .mvp-title{text-align:center;text-shadow:0 2px 6px #000;animation:mvp-enter .6s ease-out}.mvp-title b{display:block;font-size:30px;letter-spacing:5px}.mvp-title img{width:38px;height:38px;object-fit:cover;border:2px solid #e8bb5b;border-radius:50%;vertical-align:middle;margin-right:8px}
 .team-stats{pointer-events:auto;max-height:48%;overflow:auto;background:#0b1229dc;border:1px solid #d5ab59;border-radius:12px;padding:8px;display:grid;grid-template-columns:1fr 1fr;gap:8px}
 .team-stats article{min-width:0;padding:5px;border:1px solid #436990;border-radius:6px}.team-stats article.enemy{border-color:#a44d57}.team-stats strong{display:block;margin-bottom:5px;overflow:hidden;text-overflow:ellipsis}.stat-row{display:flex;justify-content:space-between;gap:3px;font:11px system-ui}.team-stats meter{display:block;width:100%;height:4px;margin:2px 0 4px;accent-color:#e0bb69}
 @keyframes mvp-enter{from{opacity:0;transform:translateY(-15px)}to{opacity:1;transform:none}}`;
 stage.append(style,panel);
 const title=document.createElement('div');title.className='mvp-title';const badge=document.createElement('b');badge.textContent='MVP';title.append(badge);
 const portrait=new Image();portrait.src=hero.cutin;portrait.alt=hero.name;title.append(portrait,document.createTextNode(hero.name));panel.append(title);
 const grid=document.createElement('div');grid.className='team-stats';panel.append(grid);
 const fields=[['damage','Damage dealt'],['received','Damage taken'],['healing','Healing'],['absorbed','Absorbed'],['criticals','Criticals'],['skills','Skills'],['kills','Eliminations'],['hp','HP']];
 const language=(online?.snapshot?.language||localStorage.getItem('idle-language-v1')||navigator.language).split('-')[0];
 const labels={it:['Danni inflitti','Danni ricevuti','Cure','Assorbiti','Critici','Abilità','Eliminazioni','HP'],es:['Daño infligido','Daño recibido','Curación','Absorbido','Críticos','Habilidades','Eliminaciones','HP'],de:['Schaden','Erlittener Schaden','Heilung','Absorbiert','Kritisch','Fertigkeiten','Eliminierungen','HP'],ja:['\u4e0e\u30c0\u30e1\u30fc\u30b8','\u88ab\u30c0\u30e1\u30fc\u30b8','\u56de\u5fa9','\u5438\u53ce','\u30af\u30ea\u30c6\u30a3\u30ab\u30eb','\u30b9\u30ad\u30eb','\u6483\u7834','HP'],ko:['\uc900 \ud53c\ud574','\ubc1b\uc740 \ud53c\ud574','\uce58\uc720','\ud761\uc218','\uce58\uba85\ud0c0','\uc2a4\ud0ac','\ucc98\uce58','HP'],zh:['\u9020\u6210\u4f24\u5bb3','\u627f\u53d7\u4f24\u5bb3','\u6cbb\u7597','\u5438\u6536','\u66b4\u51fb','\u6280\u80fd','\u51fb\u6740','HP']}[language];
 for(const i of [0,3,1,4,2,5]){
  const row=summary.players[i],card=document.createElement('article');if(i>=3)card.className='enemy';
  const name=document.createElement('strong');name.textContent=(i===index?'★ ':'')+heroes[i].name;card.append(name);
  for(const [key,label]of fields){const line=document.createElement('div');line.className='stat-row';const caption=document.createElement('span'),value=document.createElement('span');caption.textContent=labels?.[fields.findIndex(f=>f[0]===key)]??label;value.textContent=String(Math.round(row[key]));line.append(caption,value);const bar=document.createElement('meter');bar.max=Math.max(1,...summary.players.map(p=>p[key]));bar.value=row[key];card.append(line,bar);}
  grid.append(card);
 }
 const original=model.position.clone();fighters[slots[index]].companionVisible=false;
 for(let i=0;i<6;i++)fighters[slots[i]].model.visible=i===index;
 model.position.set(0,original.y+.24,0);model.rotation.y=.15;play(index,'Victory',1,true);
 const fighter=fighters[slots[index]];fighter.mixer.update(0);model.updateMatrixWorld(true);
 const feet=[];model.traverse(o=>{if(o.isBone&&/(?:foot|toebase|toe)[:_]?([lr])?$/i.test(o.name))feet.push(o);});
 const point=new T.Vector3(),footY=()=>Math.min(...feet.map(b=>b.getWorldPosition(point).y));
 const initialBounds=new T.Box3().setFromObject(model,true),soleOffset=feet.length?footY()-initialBounds.min.y:0;
 model.position.y+=.23-initialBounds.min.y;
 const ground=()=>{if(feet.length){model.updateMatrixWorld(true);model.position.y+=.23-(footY()-soleOffset);}};
 const pedestal=new T.Mesh(new T.CylinderGeometry(1.05,1.2,.22,32),new T.MeshStandardMaterial({color:0x493258,metalness:.65,roughness:.3,emissive:0xa27820,emissiveIntensity:.3}));pedestal.position.y=.12;scene.add(pedestal);
 const glow=new T.PointLight(0xffcb69,5,8);glow.position.set(0,2,2);scene.add(glow);
 const points=new Float32Array(144);for(let n=0;n<48;n++){const a=n*2.399;points[n*3]=Math.cos(a)*1.3;points[n*3+1]=(n%12)/5;points[n*3+2]=Math.sin(a)*1.3;}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(points,3));const particles=new T.Points(geometry,new T.PointsMaterial({color:0xffd76b,size:.035,transparent:true,opacity:.8,depthWrite:false}));scene.add(particles);
 const bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
 const targetY=center.y-size.y*.55,distance=Math.max(size.y/.38,size.x/Math.max(.3,camera.aspect)/.8)/(2*Math.tan(camera.fov*Math.PI/360));
 const started=performance.now(),from=camera.position.clone();
 return {draw(){ground();const elapsed=(performance.now()-started)/1000,t=Math.min(1,elapsed/.8);camera.position.lerpVectors(from,new T.Vector3(0,targetY+.5,distance),1-Math.pow(1-t,3));camera.lookAt(0,targetY,0);particles.rotation.y=elapsed*.18;},dispose(){panel.remove();style.remove();for(const object of [pedestal,particles]){scene.remove(object);object.geometry.dispose();object.material.dispose();}scene.remove(glow);}};
}
