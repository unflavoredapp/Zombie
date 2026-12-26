-- Achievement XP: an unlock pays experience once (shared/achievements.js achievementXp).
--   user_achievements.xp_paid  an account's unlock has already paid its XP. A guest's record merged in does not
--                              pay: that merge is taken on trust and must not reach player_stats.
--   player_stats.ach_*         a guest's own achievement counts, the unlocks already paid, and the last day counted.
--                              The browser still keeps the guest's list; this is only so the XP is paid once.

ALTER TABLE user_achievements
  ADD COLUMN xp_paid boolean NOT NULL DEFAULT false;

ALTER TABLE player_stats
  ADD COLUMN ach_stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN ach_paid text[] NOT NULL DEFAULT '{}',
  ADD COLUMN ach_day integer NOT NULL DEFAULT 0;
