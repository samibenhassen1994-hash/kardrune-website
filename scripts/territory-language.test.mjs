import test from 'node:test';
import assert from 'node:assert/strict';
import {adventureLanguage} from '../idle_flutter/web/combat3d/adventure-language.mjs';

for (const lang of ['en','it','es','de','ja','ko','zh']) {
  test('Adventure HUD and selection: '+lang,()=>{
    const t=adventureLanguage(lang);
    for(const [key,value] of Object.entries(t)) {
      if(typeof value !== 'function') assert.ok(value?.trim(),key);
    }
    assert.notEqual(t.safe,t.pvp);
    if(lang!=='en') assert.notEqual(t.safe,adventureLanguage('en').safe);
    assert.equal(t.hero('sam'),'Sam');
    assert.equal(t.decimal(2.5),['it','es','de'].includes(lang)?'2,5':'2.5');
  });
}
