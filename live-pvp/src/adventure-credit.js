// The optional marker comes only from the room's authoritative boss state.
const dayMs=86400000;
function chestStatement(db,id,uid,loot,now){
 const {shards,green,blue,red,orcBoss}=loot;
 const hasBoss=orcBoss===true;
 // Leave the common path compatible with databases not yet migrated.
 const column=hasBoss?',orc_boss_reward':'';
 const value=hasBoss?',1':'';
 return db.prepare(`INSERT INTO adventure_extractions(run_id,uid,shards,green,blue,red,created_at${column})
  SELECT ?1,?2,?3,?4,?5,?6,?7${value} WHERE
  (SELECT count(*) FROM adventure_extractions WHERE uid=?2 AND created_at>=?8 AND created_at<?9)<2
  ON CONFLICT(run_id) DO NOTHING`)
  .bind(id,uid,shards,green,blue,red,now,now-now%dayMs,now-now%dayMs+dayMs);
}
const changed=r=>(r.meta??r).changes>0;
export async function credit(db,id,uid,loot,now=Date.now()){
 return changed(await chestStatement(db,id,uid,loot,now).run());
}
// Duel loot does not consume the existing two daily chest/Orc credits.
export async function settleExtraction(db,id,uid,loot,duelAttempted,now,contest=0){
 if(!contest){
  if(!duelAttempted)return {standard:loot.shards>0&&await credit(db,id,uid,loot,now),duel:0};
  const duel=duelStatement(db,id,uid,now);
  if(!loot.shards)return {standard:false,duel:(await duel.first('shards'))??0};
  const [standard,paid]=await db.batch([chestStatement(db,id,uid,loot,now),duel]);
  return {standard:changed(standard),duel:paid.results?.[0]?.shards??0};
 }
 // Only a living winner whose room set the contest flag reaches this path.
 const royal=db.prepare(`INSERT INTO adventure_royal_extractions(run_id,uid,created_at)
  VALUES(?,?,?) ON CONFLICT(run_id) DO NOTHING`).bind(id,uid,now);
 const statements=[royal];
 const standardIndex=loot.shards?statements.push(chestStatement(db,id,uid,loot,now))-1:-1;
 const duelIndex=duelAttempted?statements.push(duelStatement(db,id,uid,now))-1:-1;
 const results=statements.length===1?[await royal.run()]:await db.batch(statements);
 const redeemed=changed(results[0]);
 return {standard:standardIndex>=0&&changed(results[standardIndex]),
  duel:results[duelIndex]?.results?.[0]?.shards??0,contestShards:redeemed?200:0,contestRed:redeemed?1:0};
}
function duelStatement(db,id,uid,now){
 return db.prepare(`INSERT INTO adventure_duel_extractions(run_id,uid,shards,created_at)
  SELECT ?,?,sum(amount),? FROM adventure_kill_rewards
  WHERE winner_run=? AND winner=? AND pending=1 HAVING count(*)>0
  ON CONFLICT(run_id) DO NOTHING RETURNING shards`).bind(id,uid,now,id,uid);
}
