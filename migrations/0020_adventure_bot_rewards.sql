CREATE TABLE adventure_bot_rewards (
 life TEXT PRIMARY KEY NOT NULL,
 room TEXT NOT NULL,
 winner TEXT NOT NULL REFERENCES players(uid),
 created_at INTEGER NOT NULL,
 amount INTEGER NOT NULL CHECK(amount=50),
 UNIQUE(room,winner)
);
CREATE INDEX adventure_bot_daily ON adventure_bot_rewards(winner,created_at);
CREATE TRIGGER adventure_bot_pay AFTER INSERT ON adventure_bot_rewards BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM players p JOIN skill_wallets w ON w.uid=p.uid JOIN demo_saves s ON s.uid=p.uid WHERE p.uid=NEW.winner AND p.is_banned=0) THEN RAISE(ABORT,'ACCOUNT_UNAVAILABLE') END;
 UPDATE skill_wallets SET shards=shards+NEW.amount,updated_at=NEW.created_at WHERE uid=NEW.winner;
 UPDATE demo_saves SET save_json=json_set(save_json,'$.shards',(SELECT shards FROM skill_wallets WHERE uid=NEW.winner)),revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE uid=NEW.winner;
END;
