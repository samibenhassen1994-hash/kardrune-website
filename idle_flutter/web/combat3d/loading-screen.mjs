export function createLoadingScreen(){
 const root=document.createElement('div');root.style.cssText="position:fixed;inset:0;z-index:10000;background:#101b30 url('../arena_loading.webp?v=20261212a') center/cover no-repeat;display:grid;align-items:end;padding:0 12% max(8%,env(safe-area-inset-bottom));box-sizing:border-box";
 const box=document.createElement('div');box.style.cssText='color:#ffe8b5;text-align:center;text-shadow:0 2px 4px #000;font:18px Georgia';
 const label=document.createElement('div'),bar=document.createElement('progress');bar.max=100;bar.style.cssText='width:100%;height:14px;accent-color:#e7b554';box.append(label,bar);root.append(box);document.body.append(root);
 let value=0;return {set(n){value=Math.max(value,Math.min(100,n));bar.value=value;label.textContent=Math.round(value)+'%';},async finish(){this.set(100);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));root.remove();},error(){label.textContent='Caricamento non riuscito / Loading failed';const retry=document.createElement('button');retry.textContent='Riprova / Retry';retry.onclick=()=>location.reload();box.append(retry);},dispose(){root.remove();}};
}
