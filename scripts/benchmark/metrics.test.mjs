import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,resources} from '../../benchmarks/metrics.mjs';
test('empty samples do not invent measurements',()=>{assert.equal(summarize([]).averageFps,null);assert.equal(summarize([]).p95FrameMs,null);});
test('frame metrics retain long stalls',()=>{const r=summarize([...Array(99).fill(10),1000]);assert.equal(r.frames,100);assert.equal(r.onePercentLowFps,1);assert.equal(r.freezesOver250ms,1);assert.equal(r.p95FrameMs,10);assert.equal(r.meanFrameMs,19.9);});
test('invalid samples are excluded',()=>{assert.equal(summarize([0,-1,NaN,Infinity,20]).averageFps,50);});
test('cache hints distinguish inaccessible timing',()=>{assert.deepEqual(resources([{transferSize:500,encodedBodySize:200},{transferSize:0,encodedBodySize:200},{transferSize:0,encodedBodySize:0}]),{transferBytes:500,encodedBytes:400,cacheLikely:1,unmeasurable:1});});
