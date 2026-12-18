-- Default zero keeps the old Worker compatible during rollout. It also marks
-- every historic credit as already paid, with no replay or clawback.
ALTER TABLE adventure_kill_rewards ADD COLUMN pending INTEGER NOT NULL DEFAULT 0 CHECK(pending IN (0,1));
DROP TRIGGER adventure_kill_reward_pay;
CREATE TRIGGER adventure_kill_reward_pay AFTER INSERT ON adventure_kill_rewards BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM players p JOIN skill_wallets w ON w.uid=p.uid JOIN demo_saves s ON s.uid=p.uid WHERE p.uid=NEW.winner AND p.is_banned=0) THEN RAISE(ABORT,'ACCOUNT_UNAVAILABLE') END;
 UPDATE skill_wallets SET shards=shards+NEW.amount,updated_at=NEW.created_at WHERE uid=NEW.winner AND NEW.pending=0;
 UPDATE demo_saves
 SET save_json=json_set(save_json,'$.shards',(SELECT shards FROM skill_wallets WHERE uid=NEW.winner)),revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE uid=NEW.winner AND NEW.pending=0;
END;
CREATE TABLE adventure_duel_extractions (
 run_id TEXT PRIMARY KEY NOT NULL,
 uid TEXT NOT NULL REFERENCES players(uid),
 shards INTEGER NOT NULL CHECK(shards>0),
 created_at INTEGER NOT NULL
);
CREATE TRIGGER adventure_duel_extraction_pay AFTER INSERT ON adventure_duel_extractions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM players p JOIN skill_wallets w ON w.uid=p.uid JOIN demo_saves s ON s.uid=p.uid WHERE p.uid=NEW.uid AND p.is_banned=0) THEN RAISE(ABORT,'ACCOUNT_UNAVAILABLE') END;
 UPDATE skill_wallets SET shards=shards+NEW.shards,updated_at=NEW.created_at WHERE uid=NEW.uid;
 UPDATE demo_saves
 SET save_json=json_set(save_json,'$.shards',(SELECT shards FROM skill_wallets WHERE uid=NEW.uid)),revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE uid=NEW.uid;
END;
