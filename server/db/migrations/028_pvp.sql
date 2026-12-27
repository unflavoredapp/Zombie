-- The XP of the matches people play against each other (shared/pvp.js): a level of its own, apart from the campaign's xp.
ALTER TABLE player_stats
  ADD COLUMN pvp_xp integer NOT NULL DEFAULT 0;
