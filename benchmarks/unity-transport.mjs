// Pages may recompress precompressed .gz assets. Serve opaque files and decode
// explicitly, using the browser's native streaming gzip implementation.
export async function prepareUnity(manifest){
 const urls=[];const config={...manifest};
 try{
  for(const [key,type] of [['dataUrl','application/octet-stream'],['frameworkUrl','application/javascript'],['codeUrl','application/wasm']]){
   const response=await fetch(manifest[key]);if(!response.ok)throw Error(`Unity download ${response.status}: ${key}`);
   const bytes=new Uint8Array(await response.arrayBuffer());let blob=new Blob([bytes],{type});
   if(bytes[0]===31&&bytes[1]===139){
    if(!globalThis.DecompressionStream)throw Error('Questo browser richiede un aggiornamento per avviare Unity Web.');
    blob=await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
    blob=new Blob([blob],{type});
   }
   config[key]=URL.createObjectURL(blob);urls.push(config[key]);
  }
  return {config,dispose:()=>urls.forEach(u=>URL.revokeObjectURL(u))};
 }catch(e){urls.forEach(u=>URL.revokeObjectURL(u));throw e;}
}
