-- What each of the bots has earned in the matches (server/botranks.js): they start at the bottom like anybody and go up by playing.
CREATE TABLE bot_ranks (
  name text PRIMARY KEY,
  xp integer NOT NULL DEFAULT 0
);
