import {loadQuality,saveQuality,resolveQuality,createAdaptiveResolution} from './rendering-quality.mjs';
export function createGraphicsControls(stage,renderer,onQuality,onResize){
 let mode=loadQuality(),quality=resolveQuality(mode,navigator);
 const adaptive=createAdaptiveResolution({quality,onChange:onResize});
 const select=document.createElement('select');select.setAttribute('aria-label','Graphics quality');
 select.style.cssText='position:absolute;right:8px;top:8px;z-index:25;max-width:110px;background:#102036e8;color:#ffe2a5;border:1px solid #aa8744;border-radius:6px;padding:5px;font:11px system-ui';
 for(const [value,label]of [['auto','AUTO'],['ultra-low','ULTRA LOW'],['low','LOW'],['medium','MEDIUM'],['high','HIGH']])select.add(new Option(label,value));select.value=mode;stage.append(select);
 select.onchange=()=>{mode=select.value;saveQuality(mode);quality=resolveQuality(mode,navigator);onQuality(quality);adaptive.setQuality(quality);};
 return {get quality(){return quality;},get pixelRatio(){return Math.min(devicePixelRatio,quality.dpr)*adaptive.scale;},sample:(ms,now)=>adaptive.sample(ms,now),reset:()=>adaptive.reset(),dispose:()=>select.remove()};
}
