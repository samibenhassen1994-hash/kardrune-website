-- Apply before enabling ADVENTURE_LIVE on the Worker and Pages.
CREATE TABLE adventure_tickets (
 uid TEXT PRIMARY KEY REFERENCES players(uid) ON DELETE CASCADE,
 ticket TEXT UNIQUE NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE adventure_extractions (
 run_id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES players(uid),
 shards INTEGER NOT NULL CHECK(shards BETWEEN 15 AND 150),
 green INTEGER NOT NULL CHECK(green BETWEEN 0 AND 3),
 blue INTEGER NOT NULL CHECK(blue BETWEEN 0 AND 6),
 red INTEGER NOT NULL CHECK(red BETWEEN 0 AND 3),
 created_at INTEGER NOT NULL,
 CHECK(green+blue+red BETWEEN 1 AND 6)
);
CREATE INDEX adventure_history ON adventure_extractions(uid,created_at);
CREATE TRIGGER adventure_pay AFTER INSERT ON adventure_extractions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM players p JOIN skill_wallets w ON w.uid=p.uid JOIN demo_saves s ON s.uid=p.uid WHERE p.uid=NEW.uid AND p.is_banned=0) THEN RAISE(ABORT,'ACCOUNT_UNAVAILABLE') END;
 UPDATE skill_wallets SET shards=shards+NEW.shards,updated_at=NEW.created_at WHERE uid=NEW.uid;
 INSERT INTO forge_keys(uid,color,quantity) VALUES(NEW.uid,'green',NEW.green),(NEW.uid,'blue',NEW.blue),(NEW.uid,'red',NEW.red)
 ON CONFLICT(uid,color) DO UPDATE SET quantity=forge_keys.quantity+excluded.quantity;
 UPDATE demo_saves SET save_json=json_set(save_json,'$.shards',(SELECT shards FROM skill_wallets WHERE uid=NEW.uid)), revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE uid=NEW.uid;
END;
