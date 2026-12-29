// What the bots say on the microphone (server/botvoice.js has them say it, client/game/botvoice.js plays it): every line, in the order of its clip in
// each voice's pack (scripts/voice/make.py makes the packs out of this file: change a line, and make them again). A line with a "!" in front is yelled.
// Nothing here is about who somebody is: it is the game, the aim, the mouse, the internet and your momma.

// each a player's: the name of the voice it is made from, how much higher or lower it is, how fast it talks. squeak: whose voice is still breaking
export const VOICES = [
  { from: 'am_puck', pitch: 1, speed: 1.12 },
  { from: 'am_michael', pitch: 0.94, speed: 1.05 },
  { from: 'am_fenrir', pitch: 0.97, speed: 1.12 },
  { from: 'am_echo', pitch: 1.03, speed: 1.1 },
  { from: 'am_onyx', pitch: 0.9, speed: 1.02 },
  { from: 'bm_george', pitch: 1, speed: 1.1 },
  { from: 'bm_lewis', pitch: 0.95, speed: 1.08 },
  { from: 'af_nova', pitch: 1, speed: 1.12 },
  { from: 'af_bella', pitch: 1, speed: 1.1 },
  { from: 'am_liam', pitch: 1.42, speed: 1.0, squeak: true },
];

// said when something has happened (server/botvoice.js on)
export const SAID = {
  got: ['Got one.', 'He is down.', 'One down.', 'Dropped him.', 'See ya.'],
  head: ['Right in the head!', 'One tap. Sit down.', 'Headshot. Lol.'],
  double: ['Got two!', 'Two down, two down!'],
  spree: ['I am on fire right now.', 'Nobody can stop me. Nobody.', 'Somebody clip that. Somebody clip that!'],
  rage: ['!Are you fucking kidding me?', '!Oh, fuck off!', '!That is bullshit!', '!How the fuck did that hit me?', '!What the fuck was that?', '!I shot first! I shot first!', '!My ass that hit me!', '!Shit aim, shit game!', '!Son of a bitch!', '!No! No! No! No way!', '!I had him! I had him on one health!', '!This game is so broken!', '!Oh my god, my mouse!'],
  camped: ['!Fucking camper!', '!Get out of the damn corner!', '!Move your ass!', '!He pays rent in that corner!', '!Camping ass bitch!', 'Wow. What skill. Sitting on your ass.', 'You put up curtains in that corner yet?'],
  spawned: ['!I just fucking spawned!', '!Let me spawn! Let me fucking spawn!', 'Two seconds. I was alive for two seconds.'],
  nades: ['!Who the fuck throws that?', '!Fuck your grenades!', 'Wow, a grenade. So skilled.', '!Who puts a claymore there?'],
  gloat: ['Sit your ass down.', 'Bitch, please.', 'Too damn easy.', 'Your aim is ass, bro.', 'Stay down.', 'Back to the lobby, dumbass.', 'Skill issue.', 'Are you playing with your feet?', 'Uninstall, bro.', 'I am not even trying right now.'],
  back: ['Cry about it.', 'Talk shit, get hit.', 'Lol. Mad.', 'Stay mad.', 'Cope harder.'],
  hurt: ['I am low, I am low!', 'One shot, falling back!', 'I need a medic over here!'],
  dry: ['Reloading! Cover me!', 'I am dry, I am dry!'],
  see: ['Contact!', 'I see one!', 'There are a bunch of them over here!'],
  badly: ['Can anybody on this team fucking aim?', 'We are getting our asses kicked.', 'I am carrying you clowns.', '!Wake the hell up, guys!'],
  bomb: ['I have the bomb.', 'Planting, cover me!', 'Bomb is down, hold it!', 'I am on the bomb, watch me!', '!It is armed! Go, go, go!'],
  won: ['Let us go!', 'Easy.', 'Good round, good round.'],
  lost: ['Unlucky.', 'We get them next one.', '!Stop going in alone!'],
  over: ['G G.', 'Good game, everybody.', 'One more?', 'I had lag the whole game, for the record.'],
  duel: ['!One V one me! Right now!', 'One V one me, bro. No excuses.', '!One V one! Pistols only! Come on!', 'You, me, one V one. Middle of the map.'],
  duelWon: ['!Told you! One V one champion!', 'That was the one V one. That was it. You lost.'],
  duelLost: ['That did not count. I was reloading.', '!Best of three! Best of three!'],
  quit: ['!That is it! I am done! I am uninstalling this trash!', '!I quit! I fucking quit! Bye!', '!My controller is broken now! Are you happy? I am out!', '!I am going to bed! This game sucks!'],
  quitter: ['Did he just rage quit? He rage quit!', 'Bye! Do not let the door hit you!', 'He is gone. He is actually gone.'],
  momma: [
    'Your momma so slow, she takes three rounds to plant the bomb.',
    'Your momma so big, when she spawns, the other team gets a wallhack.',
    'Your momma camps so hard, she gets her mail in that corner.',
    'Your momma so old, her first gun was a rock.',
    'Your momma aims like you, and she uses a steering wheel.',
    'Your momma so loud, she does not need a mic.',
    'Your momma so bad, the bots kicked her.',
    'Your momma so lost, she got stuck in the tutorial.',
    'Your momma snores so loud, the enemy team calls out her position.',
  ],
  mommaBack: ['!Leave my momma out of this!', 'My momma has a better K D than you.', '!Do not talk about my momma!', 'My momma is watching me play right now, dude. Not cool.'],
  squeaker: ['Whose little brother is on the mic?', 'Shut up, squeaker!', 'Bro sounds like a smoke alarm.', 'Is somebody stepping on a dog toy?', 'Does your mom know you are up this late?', 'I can only hear every second word. The rest is for bats.'],
  squeakBack: ['!I am not a squeaker! My voice is deep!', '!I am literally in the top one percent!', '!My dad works at the game company! You are getting banned!', '!Mom! They are doing it again!', '!Say that to my face! I have a yellow belt!', 'It is my microphone, okay? It is the microphone.'],
};

// two of them at each other, turn about; the first is the one who has just been got. end: 'quit' - the first has had enough; 'duel' - settled in the match
export const FIGHTS = [
  { say: ['!You are the luckiest player I have ever seen!', 'Lucky? I have killed you four times!', '!Because you sit in a corner like a house plant!', 'It is called positioning. Look it up.', '!Position this! One V one me!', '!Fine! Let us go!'], end: 'duel' },
  { say: ['!Turn your aimbot off!', 'You think this is aimbot? You ran in a straight line!', '!I was flanking!', '!You were flanking a wall!', '!I hate this team! I hate this map! I hate you!'], end: 'quit' },
  { say: ['!Who taught you to play? Your grandma?', 'Yes. And she would destroy you.', '!Bring her! I will one V two you both!', '!She is asleep! It is nine o clock!'], end: '' },
  { say: ['!Stop shooting me when I am reloading!', 'What do you want me to do? Wait?', '!Yes! Like a gentleman!', '!This is not a tea party, you clown!', '!You are a clown!', '!You are the whole circus!'], end: '' },
  { say: ['!My ping is four hundred! That is the only reason!', 'It says thirty. I can see it. It says thirty.', '!It lies! The game lies!', '!Your K D does not lie!', '!Okay! Okay! One V one, no lag, right now!'], end: 'duel' },
  { say: ['!You killed me through a wall!', 'You were standing in the window. Waving.', '!I was not waving! I was throwing a grenade!', '!You threw it at your own feet!', '!That is it! I am breaking my keyboard!'], end: 'quit' },
];

// every line once, in the order of the clips. LINES[i]: { text, yell }
export const LINES = [];
const at = new Map();
export function clipOf(text) {
  return at.get(text);
}
for (const l of [...Object.values(SAID).flat(), ...FIGHTS.flatMap((f) => f.say)]) {
  if (at.has(l)) continue;
  at.set(l, LINES.length);
  LINES.push({ text: l.replace(/^!/, ''), yell: l[0] === '!' });
}
// whose voice somebody has: always the same one, by their name
export function voiceOf(name) {
  let h = 7;
  for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % VOICES.length;
}
