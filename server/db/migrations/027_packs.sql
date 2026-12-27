-- The backpack a survivor keeps between matches (server/userpacks.js): the pack worn and what is in it.
--   owner  the key their leaderboard record goes by: an account's id, or a guest's browser id hashed
--   data   { pack: item, items: [[item, count, mag?]], lens: item, dye: item } (shared/items.js: those numbers are never reused)
CREATE TABLE packs (
  owner       text PRIMARY KEY,
  data        jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
