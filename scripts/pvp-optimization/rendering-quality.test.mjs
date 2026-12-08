import test from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY_PRESETS, resolveQuality, createAdaptiveResolution, loadQuality, saveQuality } from '../../idle_flutter/web/combat3d/rendering-quality.mjs';
test('safe defaults and storage failures', () => {
 assert.equal(resolveQuality('auto', {deviceMemory:2}).id,'ultra-low');
 assert.equal(resolveQuality('invalid').id,'medium');
 assert.equal(loadQuality({getItem(){throw Error();}}),'auto');
 assert.equal(saveQuality('high',{setItem(){throw Error();}}),false);
});
test('sustained load reduces scale; recovery needs longer headroom and ignores pauses', () => {
 const a=createAdaptiveResolution({quality:QUALITY_PRESETS.high});
 for(let t=0;t<4000;t+=25)a.sample(25,t);
 assert.ok(a.scale<1); const low=a.scale;
 a.sample(2000,4000); assert.equal(a.scale,low);
 for(let t=4020;t<6500;t+=16)a.sample(12,t);
 assert.equal(a.scale,low);
 for(let t=6500;t<15000;t+=16)a.sample(12,t);
 assert.ok(a.scale>low); assert.ok(a.scale<=1);
});
test('deadband never changes scale and reset discards stale evidence',()=>{
 const a=createAdaptiveResolution({quality:QUALITY_PRESETS.medium});
 for(let t=0;t<20000;t+=18)a.sample(18,t);
 assert.equal(a.scale,1);a.reset();assert.equal(a.scale,1);
});
