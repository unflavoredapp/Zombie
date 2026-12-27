-- What the matches people play against each other are remembered by (server/pvprecord.js).
-- The ranking's four counts, on each player's row:
ALTER TABLE player_stats
  ADD COLUMN pkills integer NOT NULL DEFAULT 0,
  ADD COLUMN pheads integer NOT NULL DEFAULT 0,
  ADD COLUMN pwins integer NOT NULL DEFAULT 0,
  ADD COLUMN previves integer NOT NULL DEFAULT 0;
CREATE INDEX player_stats_pkills ON player_stats (pkills DESC) WHERE pkills > 0;
CREATE INDEX player_stats_pheads ON player_stats (pheads DESC) WHERE pheads > 0;
CREATE INDEX player_stats_pwins ON player_stats (pwins DESC) WHERE pwins > 0;
CREATE INDEX player_stats_previves ON player_stats (previves DESC) WHERE previves > 0;

-- ...and a row for every match played to its end, one for each person in it (no bots), one for each gun they used
CREATE TABLE pvp_matches (
  id bigserial PRIMARY KEY,
  ended_at timestamptz NOT NULL,
  mode text NOT NULL,
  seconds integer NOT NULL,
  people smallint NOT NULL,
  bots smallint NOT NULL,
  won smallint NOT NULL,
  score_a integer NOT NULL,
  score_b integer NOT NULL
);
CREATE INDEX pvp_matches_ended ON pvp_matches (ended_at DESC);
CREATE TABLE pvp_players (
  match_id bigint NOT NULL REFERENCES pvp_matches (id) ON DELETE CASCADE,
  user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  guest_key text,
  name text NOT NULL,
  seconds integer NOT NULL,
  kills integer NOT NULL,
  deaths integer NOT NULL,
  heads integer NOT NULL,
  revives integer NOT NULL,
  flags integer NOT NULL,
  shots integer NOT NULL,
  hits integer NOT NULL,
  points integer NOT NULL,
  best_streak integer NOT NULL,
  best_multi integer NOT NULL,
  longest integer NOT NULL,
  won boolean NOT NULL,
  mvp boolean NOT NULL,
  weapons jsonb NOT NULL
);
CREATE INDEX pvp_players_match ON pvp_players (match_id);
CREATE INDEX pvp_players_user ON pvp_players (user_id) WHERE user_id IS NOT NULL;
