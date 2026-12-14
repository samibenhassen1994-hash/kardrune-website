-- One reward per victim run and per pair in the same room.
CREATE TABLE adventure_duels (
 victim_run TEXT PRIMARY KEY, room TEXT NOT NULL,
 winner TEXT NOT NULL REFERENCES players(uid), victim TEXT NOT NULL REFERENCES players(uid),
 created_at INTEGER NOT NULL, CHECK(winner<>victim), UNIQUE(room,winner,victim)
);
CREATE TRIGGER adventure_duel_pay AFTER INSERT ON adventure_duels BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM players p JOIN skill_wallets w ON w.uid=p.uid JOIN demo_saves s ON s.uid=p.uid WHERE p.uid=NEW.winner AND p.is_banned=0) THEN RAISE(ABORT,'ACCOUNT_UNAVAILABLE') END;
 UPDATE skill_wallets SET shards=shards+50,updated_at=NEW.created_at WHERE uid=NEW.winner;
 UPDATE demo_saves SET save_json=json_set(save_json,'$.shards',(SELECT shards FROM skill_wallets WHERE uid=NEW.winner)),revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE uid=NEW.winner;
END;
