-- XP past the old signed 32-bit column: the level keeps climbing to 6000, and that much XP
-- is past 2,147,483,647 (shared/progress.js).

ALTER TABLE player_stats
  ALTER COLUMN xp TYPE bigint;
