// More names for bots than anybody would sit down and think up (bots.js NAMES has those that were): Lockdown alone wants a hundred at once. Two
// words that go together, written the way people write what they go by. The same ones every time: what a bot has earned is kept under its name.
const A = ['lazy', 'sad', 'turbo', 'salty', 'sneaky', 'angry', 'tiny', 'mega', 'lost', 'cosmic', 'rusty', 'soggy', 'crispy', 'feral', 'silent', 'grumpy', 'frosty', 'dizzy', 'neon', 'iron', 'mellow', 'spicy', 'shady', 'hollow', 'lucky', 'broke', 'royal', 'stale', 'midnight', 'electric'];
const B = ['otter', 'toaster', 'goose', 'pickle', 'noodle', 'badger', 'waffle', 'gremlin', 'moose', 'raven', 'biscuit', 'falcon', 'wizard', 'potato', 'panda', 'viper', 'lobster', 'donut', 'hamster', 'pirate', 'cactus', 'phantom', 'squid', 'bandit', 'mango', 'walrus', 'ninja', 'llama', 'gecko', 'turnip', 'jackal', 'anvil', 'comet', 'possum', 'nugget'];
const up = (w) => w[0].toUpperCase() + w.slice(1);
const leet = (w) => w.replace(/o/, '0').replace(/e/, '3');
const STYLE = [
  (a, b) => up(a) + up(b), (a, b) => `${a}_${b}`, (a, b, n) => up(b) + n, (a, b) => a + b, (a, b) => leet(up(b)) + (b.length < 6 ? '_' : ''), (a, b, n) => `${up(a)}${up(b)}${n}`, (a, b) => `the${up(b)}`,
  (a, b, n) => `${b}.${n % 3 ? 'exe' : 'zip'}`, (a, b) => `xX${up(b)}Xx`, (a, b, n) => `${a}${b}${n}`, (a, b) => leet(a) + b, (a, b) => `Mr${up(b)}`, (a, b) => `${up(b)}TTV`, (a, b) => `not_a_${b}`,
];
const list = new Set();
for (let k = 0; k < A.length * B.length && list.size < 560; k++) {
  const a = A[(k * 7) % A.length], b = B[(k * 11 + Math.floor(k / A.length)) % B.length], name = STYLE[(k * 5 + Math.floor(k / 14)) % STYLE.length](a, b, 10 + ((k * 37) % 89));
  if (name.length <= 16) list.add(name);
}
export const MORE_NAMES = [...list];
