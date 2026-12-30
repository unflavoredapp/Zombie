// The bots' names, what they write and what the places on each map are called, as one table (words.json in the pack).
//   node tools/words.mjs <out>
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..');
const { NAMES } = await import(path.join(root, 'server/bots.js'));
const src = fs.readFileSync(path.join(root, 'server/botchat.js'), 'utf8');
const LINES = new Function(`return ${src.match(/const LINES = (\{[\s\S]*?\n\});/)[1]}`)();
const TEAM = new Function(`return ${src.match(/const TEAM = new Set\((\[[^\]]*\])\)/)[1]}`)();
const SORE = new Function(`return ${src.match(/const SORE = new Set\((\[[^\]]*\])\)/)[1]}`)();
const places = {};
for (const id of ['harrow', 'meridian', 'kestrel', 'frostpeak']) places[id] = (await import(path.join(root, `shared/${id}.js`))).PLACES;
// (the valley: where on it, from the smallest place to the largest)
places.valley = [
  [-60, 8, 60, 32, 'on the bridge'], [-150, -360, 150, -316, 'up on the dam'], [-62, -314, 62, -222, 'at A, under the dam'], [-262, -140, -150, -8, 'in the village, B'], [-90, -40, 90, 80, 'at the river by C'],
  [146, 24, 282, 156, 'at the works, D'], [34, 196, 134, 342, 'in the rail yard, E'], [-268, 158, -168, 262, 'on the farm, F'], [190, -232, 282, -140, 'up at the radio station, G'],
  [-468, 0, -376, 116, 'by the camp in the west'], [376, -90, 468, 20, 'by the camp in the east'], [-60, -222, 70, -40, 'at the upper river'], [-70, 80, 80, 200, 'at the lower river'], [-60, 200, 34, 342, 'by the timber bridge'],
  [-468, -366, -262, 0, 'in the woods in the north west'], [262, -366, 468, -90, 'in the woods in the north east'], [-468, 116, -268, 342, 'in the woods in the south west'], [282, 156, 468, 342, 'in the woods in the south east'],
  [-262, -222, -60, -8, 'in the fields by the village'], [70, -222, 262, 24, 'on the slopes under G'], [-268, -8, -90, 158, 'in the fields in the west'], [134, 156, 282, 342, 'in the fields in the south'],
];
// What they write outside a match: into the channel, and to somebody. {n} whom, {r} a room, {m} its mode, {p} who is in it, {k} a number, {g} a gun, {a} {b} a score.
const TALK = {
  // into the channel, about what is so
  room: ['{r} has {k} places', 'who wants to join {r}', 'come {r}, we need people', '{r} is going, {k} more', 'anyone for {m}?', 'need {k} for {m}', '{r} is {a}:{b}, get in', 'good game going in {r}'],
  level: ['level {k} finally', 'lvl {k} lets go', 'made it to level {k}', '{k}!! new rank', 'took forever but level {k}', 'just ranked up, {k}'],
  win: ['{a}:{b}, we took it', 'won {r} {a}:{b}', 'gg {r}, {a}:{b}', 'that was close, {a}:{b}', 'easy one, {a}:{b}', '{a}:{b} lol gg'],
  loss: ['lost {r} {a}:{b}, again', '{a}:{b}, dont ask', 'my team was asleep, {a}:{b}', 'so close, {a}:{b}', 'nt everyone in {r}'],
  streak: ['who is {n}, i cant get past them', '{n} just went off in {r}', 'watch out for {n} in {r}', '{n} is on fire today'],
  idle: ['back', 'brb', 'hey all', 'yo', 'anyone else on the hunting rifle?', 'how is everyone', 'one more then sleep', 'coffee then another round', 'ok who is warming up', 'aa12 or shotgun?', 'i keep blowing myself up', 'that roof came down on me lol', 'holo or red dot', 'need a new sidearm', 'which camo should i get', 'saving for slot 7', 'my aim is gone today', 'warm up first then snd', 'last one for me', 'you can shoot through the wood ones btw'],
  // answers
  hello: ['hey', 'yo', 'hi {n}', 'sup', 'hey hey', 'whats up', 'yo {n}', 'hey, hows it going'],
  play: ['im in {r}, {p}, come in', 'join {r}, theres a place', '{r} right now, {p}', 'yeah come to {r}', 'sure, {r}'],
  playFull: ['im in {r} but its full, next one', '{r}, full right now. ill tell you when', 'after this one, {r} is full'],
  playFree: ['sure, make a room', 'yeah pick a map', 'ok ill join you', 'lets go, which mode', 'down for that', 'yes finally someone'],
  where: ['{r}', 'in {r}, {p}', 'playing {r}'],
  whereFree: ['just in the lobby', 'lobby, doing nothing', 'here, looking for a room'],
  duel: ['any time', 'ffa then, ill find you', 'you sure about that', 'ok but no nades', '1v1 with the {g}, lets see'],
  gun: ['{g} mostly', '{g}, nothing else', 'the {g}. learned it the hard way', '{g} these days', 'still the {g}'],
  level_: ['level {k}', '{k} right now', '{k}, slowly', 'lvl {k}, you?'],
  nice: ['ty', 'gg', 'you too', 'haha thanks', 'thx, you were good too', 'got lucky'],
  thanks: ['np', 'any time', 'sure', 'no worries'],
  sorry: ['all good', 'no worries', 'forgiven. this time', 'lol its fine'],
  bye: ['cya', 'later', 'gn', 'see you next round', 'bye {n}'],
  rude: ['says you', 'lol ok', 'then come get me', 'big words from level {k}', 'cry about it', 'scoreboard', 'k'],
  bot: ['yep, bot', 'guilty. still beat you though', 'yes, a bot. your point?', 'bot, but one with feelings', '100% bot'],
  ask: ['no idea', 'maybe', 'hmm good question', 'ask me after this one', 'probably', 'dont think so', 'yeah i think so'],
  add: ['sure', 'send it', 'yeah add me'],
  any: ['lol', 'yeah', 'true', 'haha', 'same', 'fair', 'for real', 'ok', 'mood', 'that is one way to see it', 'if you say so'],
  mid: ['one sec, mid round', 'in a round, back in a sec', 'cant type, getting shot at'],
  // begun by themselves
  friend: ['hey, thanks for the add', 'yo', 'sup, play sometime?', 'hey {n}', 'added. lets play'],
  after: ['gg just now', 'gg, you play a lot?', 'that last round was good', 'good game', 'remind me not to play against you', 'we should squad up'],
  online: ['you on?', 'yo {n}, a round?', 'hey, up for {m}?', 'im in {r} if you want'],
};
// ---- the big war: a point has changed hands
LINES.front = ['{p} is ours', 'got {p}', '{p} taken, moving on', 'we have {p}', '{p} done, whats next', 'holding {p}', '{p}!! lets go'];
LINES.frontlost = ['lost {p}', 'they have {p}', 'someone get {p} back', '{p} is gone', 'nobody at {p}?', 'going back to {p}', 'they are all at {p}'];
for (const k of ['front', 'frontlost']) if (Array.isArray(TEAM)) TEAM.push(k); else TEAM.add?.(k);
fs.writeFileSync(process.argv[2], JSON.stringify({ names: NAMES, lines: LINES, team: TEAM, sore: SORE, places, talk: TALK }));
console.log(NAMES.length, 'names,', Object.values(LINES).flat().length, 'lines');
process.exit(0);
