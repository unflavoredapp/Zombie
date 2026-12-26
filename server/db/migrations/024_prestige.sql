-- Prestige (shared/progress.js): how many times a player has prestiged. The level and the XP stay;
-- the perks they picked stay, and the next prestige tier opens.

ALTER TABLE player_stats
  ADD COLUMN prestige integer NOT NULL DEFAULT 0;
