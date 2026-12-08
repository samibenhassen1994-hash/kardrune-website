import {GLTFLoader} from './vendor/GLTFLoader.js';
import {KTX2Loader} from './vendor/loaders/KTX2Loader.js';
import {MeshoptDecoder} from './vendor/libs/meshopt_decoder.module.js';
const CACHE='kr-pvp3d-models-v1';
export function createOptimizedLoader(renderer,signal){
 const ktx=new KTX2Loader().setTranscoderPath('vendor/libs/basis/').setWorkerLimit(2).detectSupport(renderer);
 const loader=new GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder);
 async function bytes(path){
  const url=new URL(path,location.href);let cache;
  const persistent=url.origin===location.origin&&/\/optimized\/packed\/[\w-]+-[a-f0-9]{12}\.glb$/.test(url.pathname);
  if(persistent)try{cache=await caches.open(CACHE);const hit=await cache.match(url);if(hit)return hit.arrayBuffer();}catch{}
  const response=await fetch(url,{signal,credentials:'omit'});if(!response.ok)throw Error(`Asset HTTP ${response.status}`);
  const data=await response.arrayBuffer();if(new DataView(data).getUint32(0,true)!==0x46546c67)throw Error('Invalid GLB');
  if(cache)try{await cache.put(url,new Response(data,{headers:{'Content-Type':'model/gltf-binary'}}));const keys=await cache.keys();for(const key of keys.slice(0,Math.max(0,keys.length-24)))await cache.delete(key);}catch{}
  return data;
 }
 return {bytes,parse:data=>loader.parseAsync(data,location.href),load:async path=>loader.parseAsync(await bytes(path),location.href),dispose:()=>ktx.dispose()};
}
