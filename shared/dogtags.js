// Kill Confirmed, as both ends know it (server/killconfirmed.js plays it): whoever is shot down drops their tags, and a kill is worth nothing until
// somebody of the other side has picked them up. Their own side picking them up instead is a kill that never was.
export const TAGS = { SIDE: 8, GOAL: 40, TIME: 480, RESPAWN: 3, R: 1.25 /* m: near enough to pick one up */, TALL: 2, STAY: 40 /* s it lies there */, MOST: 24 };
