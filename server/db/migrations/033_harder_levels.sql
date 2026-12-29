-- The matches' XP is ten times what it was a piece (a kill 500), and a level takes far more of it (shared/pvp.js pvpNeed). Everybody keeps the level they
-- have and how far they are into it: old: 1000 + 450 l + 10 l^2 from level l to the next; new: 15000 + 9000 l + 500 l^2.
CREATE TEMP TABLE lv AS
  SELECT l, 1000 + 450 * l + 10 * l * l AS was, 15000 + 9000 * l + 500 * l * l AS now,
    COALESCE(SUM(1000 + 450 * l + 10 * l * l) OVER (ORDER BY l ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS was0,
    COALESCE(SUM(15000 + 9000 * l + 500 * l * l) OVER (ORDER BY l ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS now0
  FROM generate_series(1, 50) AS l;
UPDATE player_stats p SET pvp_xp = LEAST(2147483647, v.now0 + floor(LEAST(CASE WHEN v.l = 50 THEN 1e9 ELSE 0.9999 END, (p.pvp_xp - v.was0)::numeric / v.was) * v.now))::int
  FROM lv v WHERE p.pvp_xp > 0 AND p.pvp_xp >= v.was0 AND (v.l = 50 OR p.pvp_xp < v.was0 + v.was);
UPDATE bot_ranks p SET xp = LEAST(2147483647, v.now0 + floor(LEAST(CASE WHEN v.l = 50 THEN 1e9 ELSE 0.9999 END, (p.xp - v.was0)::numeric / v.was) * v.now))::int
  FROM lv v WHERE p.xp > 0 AND p.xp >= v.was0 AND (v.l = 50 OR p.xp < v.was0 + v.was);
DROP TABLE lv;
