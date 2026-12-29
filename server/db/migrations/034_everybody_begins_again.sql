-- Everybody begins again: level 1, no Dinar, nothing bought and nothing unlocked, people and bots alike. What was won and lost, the matches
-- played, friends and settings stay.
UPDATE player_stats SET pvp_xp = 0, dinar = 0, owned = '{}', ach_stats = '{}'::jsonb, ach_paid = '{}', ach_day = 0;
DELETE FROM user_achievements;
DELETE FROM user_achievement_stats;
DELETE FROM bot_ranks;
