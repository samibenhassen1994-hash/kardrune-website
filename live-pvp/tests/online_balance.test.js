import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OnlineDuel} from '../src/online_duel.js';
import {generateBotDeck,chooseBotCard} from '../src/bot_policy.js';
import {buildHand,starterForRound} from '../src/rules.js';
const ranks=[0,100,250,500,900,1500];
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
test('reproducible realtime matches across six leagues use the three-card draw and D20 opener',t=>{
 for(const rank of ranks){
  let wins=0,draws=0,seconds=0,rounds=0;
  for(let n=0;n<36;n++){
   const random=rng(12345+n+rank),decks=[generateBotDeck(rank,random),generateBotDeck(rank,random)];
   const used=[[],[]],score=[0,0],first=Math.floor(random()*2);
   for(let round=1;round<=3&&!score.includes(2);round++){
    const cards=decks.map((deck,i)=>{
     const hand=buildHand(deck,used[i]);
     assert.equal(hand.length,3);used[i].push(...hand.map(c=>c.id));
     const id=chooseBotCard({hand,remaining:deck.filter(c=>!used[i].includes(c.id)),points:rank,style:i?'strategic':'aggressive',score:[score[i],score[1-i]]},random);
     return hand.find(c=>c.id===id);
    });
    const starter=starterForRound(first,round);
    const duel=new OnlineDuel({matchId:'simulation',round,starter,cards,now:0,random});
    for(let ms=100;duel.engine.state==='running'&&ms<=60100;ms+=100){
     duel.advance(ms);duel.botAction(0,rank,ms);duel.botAction(1,rank,ms);
    }
    const actions=duel.events.filter(e=>e.type==='action');assert.equal(actions[0].actor,starter);
    assert.ok(duel.roundLog.some(e=>e.kind==='hit'));assert.equal(duel.engine.state,'finished');
    if(duel.engine.winner!=='draw')score[duel.engine.winner]++;
    seconds+=duel.engine.time;rounds++;
   }
   if(score[0]>score[1])wins++;if(score[0]===score[1])draws++;
  }
  t.diagnostic(JSON.stringify({rank,matches:36,wins,draws,meanRoundSeconds:Math.round(seconds/rounds)}));
 }
});
