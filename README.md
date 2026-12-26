# Ztranded

A browser first-person zombie survival game. Pick a map, move with three bot survivors, and finish the mission.

## Play

```bash
npm install
npm run dev
```

WASD move, mouse look, click fire, R reload, E revive a downed bot, Shift sprint.

Maps:

- Mercy Ward: reach the pharmacy, hold the courtyard, reach the ambulance.
- Rail Cut: restart the generator, hold the platform, board the train.
- Flood Dock: recover three caches and reach the boat.

## Playtest

```bash
npm run dev
npm run playtest
```

The playtest bot starts each map, walks the mission, fights, and prints what broke or needs work.

## Hosted path

`/ztranded` opens Ztranded. `/zombie` and `/studio` redirect there.
