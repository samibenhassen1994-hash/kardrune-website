-- Expand chest-only limits before deploying variable LIVE chest rewards.
-- One normal chest can award 10; three normal plus three gold can award 195.
-- Copy the old ledger before attaching its trigger so old payouts are not replayed.
CREATE TABLE adventure_extractions_next (
 run_id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES players(uid),
 shards INTEGER NOT NULL,
 green INTEGER NOT NULL CHECK(green BETWEEN 0 AND 3),
 blue INTEGER NOT NULL CHECK(blue BETWEEN 0 AND 6),
 red INTEGER NOT NULL,
 created_at INTEGER NOT NULL,
 orc_boss_reward INTEGER NOT NULL DEFAULT 0 CHECK(orc_boss_reward IN (0,1)),
 CHECK(red BETWEEN orc_boss_reward AND 3+orc_boss_reward),
 CHECK(green+blue+red-orc_boss_reward BETWEEN 0 AND 6),
 CHECK(
   (shards=100 AND green+blue+red=1 AND orc_boss_reward=1)
   OR (shards-100*orc_boss_reward BETWEEN 10 AND 195
       AND green+blue+red-orc_boss_reward BETWEEN 1 AND 6)
 )
);
INSERT INTO adventure_extractions_next(run_id,uid,shards,green,blue,red,created_at,orc_boss_reward)
 SELECT run_id,uid,shards,green,blue,red,created_at,orc_boss_reward FROM adventure_extractions;
DROP TABLE adventure_extractions;
ALTER TABLE adventure_extractions_next RENAME TO adventure_extractions;
CREATE INDEX adventure_history ON adventure_extractions(uid,created_at);
CREATE TRIGGER adventure_pay AFTER INSERT ON adventure_extractions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM players p JOIN skill_wallets w ON w.uid=p.uid JOIN demo_saves s ON s.uid=p.uid WHERE p.uid=NEW.uid AND p.is_banned=0) THEN RAISE(ABORT,'ACCOUNT_UNAVAILABLE') END;
 UPDATE skill_wallets SET shards=shards+NEW.shards,updated_at=NEW.created_at WHERE uid=NEW.uid;
 INSERT INTO forge_keys(uid,color,quantity) VALUES(NEW.uid,'green',NEW.green),(NEW.uid,'blue',NEW.blue),(NEW.uid,'red',NEW.red)
 ON CONFLICT(uid,color) DO UPDATE SET quantity=forge_keys.quantity+excluded.quantity;
 UPDATE demo_saves SET save_json=json_set(save_json,'$.shards',(SELECT shards FROM skill_wallets WHERE uid=NEW.uid)), revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE uid=NEW.uid;
END;
