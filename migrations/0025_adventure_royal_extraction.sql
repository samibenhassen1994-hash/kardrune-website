-- Separate, idempotent extraction entry for the room's single contested chest.
-- Existing standard and duel loot tables, caps and credits are unchanged.
CREATE TABLE adventure_royal_extractions (
 run_id TEXT PRIMARY KEY NOT NULL,
 uid TEXT NOT NULL REFERENCES players(uid),
 created_at INTEGER NOT NULL
);
CREATE TRIGGER adventure_royal_pay AFTER INSERT ON adventure_royal_extractions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM players p JOIN skill_wallets w ON w.uid=p.uid JOIN demo_saves s ON s.uid=p.uid WHERE p.uid=NEW.uid AND p.is_banned=0) THEN RAISE(ABORT,'ACCOUNT_UNAVAILABLE') END;
 UPDATE skill_wallets SET shards=shards+200,updated_at=NEW.created_at WHERE uid=NEW.uid;
 INSERT INTO forge_keys(uid,color,quantity) VALUES(NEW.uid,'red',1)
 ON CONFLICT(uid,color) DO UPDATE SET quantity=forge_keys.quantity+excluded.quantity;
 UPDATE demo_saves
 SET save_json=json_set(save_json,'$.shards',(SELECT shards FROM skill_wallets WHERE uid=NEW.uid)),revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE uid=NEW.uid;
END;
