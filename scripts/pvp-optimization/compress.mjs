import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,readdirSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
const base='idle_flutter/web/combat3d/optimized',out=base+'/packed';mkdirSync(out,{recursive:true});
const executable=process.env.GLTFPACK||'benchmark-work/tools/gltfpack/gltfpack.exe';
const selected=process.argv.slice(2);const reports=selected.length?JSON.parse(readFileSync(base+'/compression-report.json')):[];
for(const name of readdirSync(base).filter(n=>n.endsWith('.glb')&&(!selected.length||selected.includes(n)))){
 const input=(name==='Apollo.glb'?'idle_flutter/web/combat3d':base)+'/'+name,temp=out+'/'+name;
 execFileSync(executable,['-i',input,'-o',temp,'-cc','-ce','ext','-tc','-tu','normal','-tq','8','-tj','2','-kn','-km','-ke','-af','0','-ar','16','-vp','16','-vt','14','-vn','12','-ac'],{stdio:'inherit'});
 const data=readFileSync(temp),hash=createHash('sha256').update(data).digest('hex').slice(0,12),file=name.replace('.glb','-'+hash+'.glb');renameSync(temp,out+'/'+file);
 const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
 const old=reports.findIndex(r=>r.name===name);if(old>=0)reports.splice(old,1);reports.push({name,url:'optimized/packed/'+file,rawBytes:readFileSync(input).length,bytes:data.length,animations:gltf.animations?.map(a=>a.name)||[],extensions:gltf.extensionsRequired||[]});
 console.log(name,data.length);
 writeFileSync(base+'/compression-report.json',JSON.stringify(reports,null,2));
}
