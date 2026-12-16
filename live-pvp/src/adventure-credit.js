// The optional marker comes only from the room's authoritative boss state.
const dayMs=86400000;
export async function credit(db,id,uid,loot,now=Date.now()){
 const {shards,green,blue,red,orcBoss}=loot;
 const hasBoss=orcBoss===true;
 // Leave the common path compatible with databases not yet migrated.
 const column=hasBoss?',orc_boss_reward':'';
 const value=hasBoss?',1':'';
 const result=await db.prepare(`INSERT INTO adventure_extractions(run_id,uid,shards,green,blue,red,created_at${column})
  SELECT ?1,?2,?3,?4,?5,?6,?7${value} WHERE
  (SELECT count(*) FROM adventure_extractions WHERE uid=?2 AND created_at>=?8 AND created_at<?9)<2
  ON CONFLICT(run_id) DO NOTHING`)
  .bind(id,uid,shards,green,blue,red,now,now-now%dayMs,now-now%dayMs+dayMs).run();
 return (result.meta??result).changes>0;
}
