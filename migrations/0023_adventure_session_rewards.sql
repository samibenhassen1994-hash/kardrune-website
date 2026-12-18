-- Preserve both older ledgers (and their payout triggers) for historical accounting.
-- Only this new ledger is written by the per-expedition reward flow.
CREATE TABLE adventure_kill_rewards (
 victim_run TEXT PRIMARY KEY NOT NULL,
 room TEXT NOT NULL, winner_run TEXT NOT NULL,
 winner TEXT NOT NULL REFERENCES players(uid),
 victim TEXT REFERENCES players(uid),
 created_at INTEGER NOT NULL,
 amount INTEGER NOT NULL CHECK(amount IN (60,45,30,15,10)),
 CHECK(winner_run<>victim_run),
 CHECK(victim IS NULL OR winner<>victim)
);
CREATE INDEX adventure_kill_reward_session ON adventure_kill_rewards(winner_run);
-- A returning human opponent still cannot be farmed by the same winner in one room.
-- Distinct bot lives have no room quota. Each life can settle only once.
CREATE UNIQUE INDEX adventure_kill_reward_human_pair
 ON adventure_kill_rewards(room,winner,victim) WHERE victim IS NOT NULL;
CREATE TRIGGER adventure_kill_reward_pay AFTER INSERT ON adventure_kill_rewards BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM players p JOIN skill_wallets w ON w.uid=p.uid JOIN demo_saves s ON s.uid=p.uid WHERE p.uid=NEW.winner AND p.is_banned=0) THEN RAISE(ABORT,'ACCOUNT_UNAVAILABLE') END;
 UPDATE skill_wallets SET shards=shards+NEW.amount,updated_at=NEW.created_at WHERE uid=NEW.winner;
 UPDATE demo_saves
 SET save_json=json_set(save_json,'$.shards',(SELECT shards FROM skill_wallets WHERE uid=NEW.winner)),revision=revision+1,updated_at=CURRENT_TIMESTAMP
 WHERE uid=NEW.winner;
END;
