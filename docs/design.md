# Who the game is for

Read this before you add or grow a feature. Building a feature is cheap; deciding which ones belong is the hard part.

This is **Port Alder PD**: a small city at work, six officers in it, and one person over it who does two things. As dispatch they send the units and answer
the calls. As the director they set things off - a robbery, a gun in somebody's glove box, a driver who will not stop - and turn the city's dials.
What comes of any of it is up to whoever it was given to.

## Who it's for

People who would rather watch a story come about than win a match: who like to look over somebody's shoulder, and to see what happens if.

## What it is

**Any officer's own eyes, at any moment, live.** Everything else is there so that there is something worth seeing out of them.

## What holds

- Nothing is scripted once it has begun. A stop, a chase, a shooting is decided by those in it, from one moment to the next.
- Nobody plays an officer. One may calm one down, or not.
- What somebody has to hide is dealt apart from how they look and what they drive. `scripts/test-patrol.js` holds the code to that.
- It keeps to what police do: papers, checks, codes on the radio, a cell at the end of it, an ambulance for whoever was shot.

## Pillars

Every feature should make at least one of these stronger and none of them weaker.

1. **Straight in.** No menu between the button and the fight, bots in every empty place, a few seconds to respawn, a match over in minutes.
   (Search and Destroy keeps whoever is down out until the round is over, on purpose: there one looks out of a teammate's eyes instead.)
2. **The gun feels right.** What the hands, the sights, the recoil, the shell and the sound do is most of what a player does here.
3. **A fair fight.** Somebody who has played longer has more to choose from, never something plainly better: an unlock costs what it gives
   (a round that burns hits softer). What can be earned to show off - ranks, camo, calling cards - has no effect at all.
4. **Room to be clever.** Walls that shots go through, doors that explosives open, a way round for every way in.

A feature that slows the way in, or sells an edge, does not belong in it.

## Not this game

Anything a player has to manage between matches to keep up, and anything bought that wins a fight.

## Experiments

Special rounds, vehicles and walls that come down are here to be tried. What does not make a better fight goes.

## Crews, and taking somebody over

- **Crews** (`server/patrol/gangs.js`) come in twos to fours, masked, for the bank, a wallet or nothing at all. What they set out to do is given; how it goes is not: each of them decides for themselves to run, shoot, stay in the car or give up (`gunfight.js`).
- **Taking somebody over** (`server/patrol/hands.js`): the player may be any driver or passer-by. The police get no hint of who is played. They answer what they see: speeding, shouting, a gun.
