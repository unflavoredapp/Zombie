-- Who has been reported in a match, by whom and for what (server/monitors.js): one row for each pair, the latest.
CREATE TABLE player_reports (
  target text NOT NULL,
  by text NOT NULL,
  why text NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (target, by)
);
-- Who wears an ankle monitor, and until when (null: until an admin takes it off).
CREATE TABLE ankle_monitors (
  target text PRIMARY KEY,
  why text NOT NULL,
  until timestamptz
);
