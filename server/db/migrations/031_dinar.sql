-- Dinar, earned by playing, and what somebody has bought with it (shared/pvp.js SHOP: the keys).
ALTER TABLE player_stats
  ADD COLUMN dinar integer NOT NULL DEFAULT 0 CHECK (dinar >= 0),
  ADD COLUMN owned text[] NOT NULL DEFAULT '{}';
-- What a level had opened before there was a shop stays with whoever had it (shared/pvp.js ownedAt), by the XP that level took.
UPDATE player_stats SET owned = ARRAY(
  SELECT k FROM (VALUES
    ('gun4', 3400), ('gun5', 12300), ('gun6', 32100), ('gun7', 0), ('gun8', 0), ('gun9', 0), ('side1', 5840), ('side2', 21000),
    ('side3', 0), ('round1', 3400), ('round2', 8800), ('round3', 21000), ('round4', 45760), ('camo1', 1460), ('camo2', 8800), ('camo3', 16360),
    ('camo4', 26240), ('camo5', 45760), ('camo6', 71400), ('camo7', 129200), ('camo8', 208000), ('light2', 3400), ('light3', 12300), ('light4', 26240),
    ('light5', 53600), ('pic4', 1460), ('pic5', 3400), ('pic6', 8800), ('pic7', 16360), ('pic8', 26240), ('pic9', 45760), ('pic10', 81400),
    ('pic11', 208000), ('border1', 1460), ('border2', 5840), ('border3', 12300), ('border4', 21000), ('border5', 38600), ('border6', 71400), ('border7', 129200),
    ('border8', 310300), ('border9', 783200), ('card2', 1460), ('card3', 3400), ('card4', 8800), ('card5', 16360), ('card6', 32100), ('card7', 53600),
    ('card8', 103700), ('card9', 208000)
  ) AS was(k, xp) WHERE was.xp <= player_stats.pvp_xp
) WHERE pvp_xp > 0;
