// The stats page (/stats): the whole game's numbers from GET /api/stats (server/publicstats.js), drawn again every
// half minute, and the admin's part from GET /api/stats/admin when the browser is signed in as an admin.
import { GAME } from '../../shared/brand.js';
import { fmt, lineChart, barChart, hbars, donut, heatmap } from './charts.js';
import { serverPath } from '../net/api.js';
import { el as h } from '../ui/dom.js'; // (an element, as the game's UI makes them)

const C = {
  blood: '#d42a2a',
  bloodDeep: '#7a0d12',
  bone: '#e6dfcf',
  boneDim: 'rgba(230, 223, 207, 0.45)',
  amber: '#e8a33d',
  sick: '#a3d64e',
  steel: '#9fb0bb',
  moon: '#8fb4e0',
  brass: '#c9a54a',
};
const MODE_COLOR = { tdm: C.amber, ffa: C.blood, conquest: C.moon };
const SIDES = ['Cutters', 'Salvors'];
const RANGE_LABEL = { '7d': '7 days', '30d': '30 days', '90d': '90 days', all: 'All time' };
const REFRESH_MS = 30_000;

const card = (parent, title, sub = '', cls = '') => {
  const c = h('section', `st-card ${cls}`, parent);
  const head = h('header', 'st-card-h', c);
  h('h3', '', head, title);
  if (sub) h('p', 'st-card-s', head, sub);
  return h('div', 'st-card-b', c);
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayLabel = (key, _i, long) => {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return long ? `${WD[dt.getUTCDay()]}, ${MONTHS[m - 1]} ${d}` : `${MONTHS[m - 1]} ${d}`;
};
const ago = (iso) => {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
};
const dateText = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};
const running = (base, values) => {
  let t = base;
  return values.map((v) => (t += v));
};
const pctOf = (a, b) => (b ? Math.round((100 * a) / b) : 0);

// a number that counts up to where it is going
function counter(el, to, format = fmt.int) {
  const from = el._v ?? 0;
  el._v = to;
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = format(to);
    return;
  }
  const t0 = performance.now();
  const ms = from ? 900 : 1600;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - (1 - k) ** 3;
    el.textContent = format(from + (to - from) * e);
    if (k < 1 && el._v === to) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------------------------------------------------------------- the page
const root = document.getElementById('stats');
const params = new URLSearchParams(location.search);
let range = RANGE_LABEL[params.get('range')] ? params.get('range') : '30d';

const head = h('header', 'st-top', root);
const brand = h('a', 'st-brand', head);
brand.href = '/';
h('span', 'st-brand-a', brand, GAME.top);
h('span', 'st-brand-b', brand, GAME.bottom);
const live = h('div', 'st-live', head);
const liveDot = h('i', 'st-dot', live);
const liveTxt = h('span', '', live, 'Counting…');
const play = h('a', 'st-play', head, 'Play now');
play.href = '/';

const hero = h('section', 'st-hero', root);
h('div', 'st-kicker', hero, 'Kill count');
const heroNum = h('div', 'st-hero-n', hero, '0');
const heroSub = h('div', 'st-hero-s', hero, 'kills');

const tiles = h('section', 'st-tiles', root);
const TILES = [
  ['players', 'Players', (t) => `${fmt.int(t.accounts)} accounts · ${fmt.int(t.guests)} guests`],
  ['matches', 'Matches played', null],
  ['hours', 'Hours played', null, fmt.one],
  ['headshots', 'Headshots', (t) => `${t.headPct}% of all kills`],
  ['shots', 'Rounds fired', (t) => `${t.accuracy}% found somebody`],
  ['flags', 'Bombs armed or cut', null],
  ['revives', 'Teammates revived', null],
  ['triples', 'Triple kills or better', (t) => (t.triples === 1 ? '1 match with one' : `${fmt.int(t.triples)} matches with one`)],
];
const tileEls = {};
for (const [key, name, , format] of TILES) {
  const t = h('div', 'st-tile', tiles);
  const n = h('div', 'st-tile-n', t, '0');
  h('div', 'st-tile-l', t, name);
  const s = h('div', 'st-tile-s', t, '');
  tileEls[key] = { n, s, format: format || fmt.int };
}

const nowWrap = h('section', 'st-now', root);
nowWrap.hidden = true;

const bar = h('nav', 'st-range', root);
h('span', 'st-range-l', bar, 'Showing');
const rangeBtns = {};
for (const k of Object.keys(RANGE_LABEL)) {
  const b = h('button', 'st-range-b', bar, RANGE_LABEL[k]);
  b.type = 'button';
  b.addEventListener('click', () => {
    if (range === k) return;
    range = k;
    const u = new URL(location.href);
    u.searchParams.set('range', k);
    history.replaceState(null, '', u);
    load(true);
  });
  rangeBtns[k] = b;
}
const updated = h('span', 'st-updated', bar, '');

const err = h('div', 'st-err', root);
err.hidden = true;

const grid = h('main', 'st-grid', root);
const G = {};
G.growKills = card(grid, 'Kills, all told', 'Since the first match', 'st-half');
G.growPlayers = card(grid, 'Players, all told', 'Everyone who has ever played, as the count grew', 'st-half');
G.weapons = card(grid, 'Deadliest guns', 'Kills, with headshots and accuracy', 'st-half');
G.modes = card(grid, 'What people play', 'Matches in each mode', 'st-half');
G.top = card(grid, 'Top players', 'Most kills in this range', 'st-wide');
G.records = card(grid, 'Hall of records', 'The most one player has done in one match', 'st-wide');
G.players = card(grid, 'Players a day', 'New faces on top of those coming back', 'st-half');
G.matches = card(grid, 'Matches a day', '', 'st-half');
G.kills = card(grid, 'Kills a day', 'And how many were headshots', 'st-half');
G.peak = card(grid, 'Most playing at once', 'Busiest moment of each day', 'st-half');
G.online = card(grid, 'The last 24 hours', 'Players in a game, every 15 minutes', 'st-half');
G.heat = card(grid, 'When it is busiest', 'Sessions begun, by hour of the week (your time)', 'st-half');
G.recent = card(grid, 'Latest matches', '', 'st-wide');

const adminWrap = h('section', 'st-admin', root);
adminWrap.hidden = true;

const foot = h('footer', 'st-foot', root);
foot.textContent = 'Numbers come from every match played to its end on the live servers; bots are not counted. Days are UTC days.';

// ---------------------------------------------------------------- filling it in
function renderPublic(d) {
  const t = d.totals;
  counter(heroNum, t.kills);
  heroSub.textContent = t.firstMatchAt ? `kills since ${dateText(t.firstMatchAt)}` : 'kills';
  for (const [key, , sub] of TILES) {
    const e = tileEls[key];
    counter(e.n, t[key] || 0, e.format);
    e.s.textContent = sub ? sub(t) : '';
  }
  renderLive(d.live);

  const days = d.daily;
  const labels = days.map((x) => x.day);
  const col = (k) => days.map((x) => x[k]);
  lineChart(G.growPlayers, { labels, labelFormat: dayLabel, series: [{ name: 'Players', values: running(d.base.players, col('newPlayers')), color: C.amber, area: true }] });
  lineChart(G.growKills, { labels, labelFormat: dayLabel, series: [{ name: 'Kills', values: running(d.base.kills, col('kills')), color: C.blood, area: true }] });
  barChart(G.players, {
    labels,
    labelFormat: dayLabel,
    stacked: true,
    series: [
      { name: 'Returning', values: days.map((x) => Math.max(0, x.players - x.newPlayers)), color: C.bloodDeep },
      { name: 'New', values: col('newPlayers'), color: C.amber },
    ],
  });
  barChart(G.matches, { labels, labelFormat: dayLabel, legend: false, series: [{ name: 'Matches', values: col('matches'), color: C.moon }] });
  lineChart(G.kills, {
    labels,
    labelFormat: dayLabel,
    series: [
      { name: 'Kills', values: col('kills'), color: C.blood, area: true },
      { name: 'Headshots', values: col('headshots'), color: C.bone, dashed: true },
    ],
  });
  lineChart(G.peak, { labels, labelFormat: dayLabel, series: [{ name: 'At once', values: col('peak'), color: C.sick, area: true }] });

  const online = d.online24h;
  const hhmm = (iso, _i, long) => {
    const dt = new Date(iso);
    const s = dt.toLocaleTimeString([], { hour: 'numeric', minute: long ? '2-digit' : undefined });
    return s.replace(':00', '').replace(' ', '').toLowerCase();
  };
  lineChart(G.online, { labels: online.map((x) => x.at), labelFormat: hhmm, series: [{ name: 'Playing', values: online.map((x) => x.players), color: C.amber, area: true }] });

  // the week's hours turned from UTC to the browser's time
  const off = Math.round(-new Date().getTimezoneOffset() / 60);
  const local = new Array(168).fill(0);
  d.heatmap.forEach((v, i) => (local[(((i + off) % 168) + 168) % 168] += v));
  heatmap(G.heat, local);

  donut(G.modes, d.modes.map((m) => ({ label: `${m.label} · ${fmt.one(m.minutes)} min`, value: m.matches, color: MODE_COLOR[m.key] || C.steel })), { caption: 'matches' });
  hbars(G.weapons, d.weapons.slice(0, 10).map((w) => ({ label: w.label, value: w.kills, note: [`${w.headPct}% headshots`, w.accuracy !== null && `${w.accuracy}% accuracy`].filter(Boolean).join(' · ') })), { color: C.amber });

  renderRecords(d.records);
  table(
    G.top,
    ['', 'Player', 'Kills', 'K/D', 'Headshots', 'Wins', 'MVP', 'Flags', 'Revives', 'Matches'],
    d.topPlayers.map((p, i) => [`#${i + 1}`, p.name + (p.account ? ' ★' : ''), fmt.int(p.kills), p.kd.toFixed(2), `${p.headPct}%`, fmt.int(p.wins), fmt.int(p.mvps), fmt.int(p.flags), fmt.int(p.revives), fmt.int(p.matches)])
  );
  table(
    G.recent,
    ['Ended', 'Mode', 'Result', 'Players', 'Kills', 'Most points', 'Length'],
    d.recent.map((r) => [ago(r.endedAt), r.mode, r.won < 0 ? 'Every man for himself' : `${SIDES[r.won] || '-'} won ${r.score[r.won]} to ${r.score[1 - r.won]}`, `${r.people}${r.bots ? ` + ${r.bots} bots` : ''}`, fmt.int(r.kills), r.best, `${fmt.one(r.minutes)} min`])
  );
}

function renderLive(lv) {
  if (!lv) return;
  liveDot.classList.toggle('on', lv.players > 0);
  liveTxt.textContent = lv.players > 0 ? `${fmt.int(lv.players)} playing now in ${fmt.int(lv.games)} game${lv.games === 1 ? '' : 's'}` : 'Nobody playing right now. Be the first.';
  nowWrap.replaceChildren();
  const list = (lv.list || []).filter((g) => g.players > 0);
  nowWrap.hidden = !list.length;
  if (!list.length) return;
  h('div', 'st-now-l', nowWrap, 'Running now');
  for (const g of list) {
    const a = h('a', 'st-game', nowWrap);
    a.href = `/?game=${encodeURIComponent(g.code)}`;
    h('div', 'st-game-n', a, g.name || 'A game');
    h('div', 'st-game-s', a, `${g.players}/${g.max} players`);
    h('div', 'st-game-j', a, 'Join');
  }
}

function renderRecords(r) {
  const el = G.records;
  el.replaceChildren();
  const grid = h('div', 'st-recs', el);
  const rec = (title, value, who, when) => {
    const c = h('div', 'st-rec', grid);
    h('div', 'st-rec-t', c, title);
    h('div', 'st-rec-v', c, value);
    if (who) h('div', 'st-rec-w', c, who);
    if (when) h('div', 'st-rec-d', c, dateText(when));
  };
  const any = Object.values(r).some(Boolean);
  if (!any) return h('div', 'ch-empty', el, 'Nothing yet');
  const say = (k, title, text) => r[k] && rec(title, text(r[k].value), `${r[k].name} · ${r[k].mode}`, r[k].at);
  say('mostKills', 'Most kills', fmt.int);
  say('bestStreak', 'Longest streak', (v) => `${v} kills`);
  say('bestMulti', 'Biggest multi-kill', (v) => `${v} in a row`);
  say('mostHeadshots', 'Most headshots', fmt.int);
  say('longestKill', 'Longest kill', (v) => `${v} m`);
  say('mostPoints', 'Most points', fmt.int);
  say('mostFlags', 'Most bombs armed or cut', fmt.int);
  say('mostRevives', 'Most revives', fmt.int);
}

// rows: arrays of cells, each a string or { text, color }
function table(el, cols, rows) {
  el.replaceChildren();
  if (!rows.length) return h('div', 'ch-empty', el, 'Nothing yet');
  const wrap = h('div', 'st-tw', el);
  const t = h('table', 'st-t', wrap);
  const tr = h('tr', '', h('thead', '', t));
  for (const c of cols) h('th', '', tr, c);
  const body = h('tbody', '', t);
  for (const r of rows) {
    const row = h('tr', '', body);
    for (const c of r) {
      const td = h('td', '', row, typeof c === 'object' && c ? c.text : c);
      if (c && c.color) td.style.color = c.color;
    }
  }
}

// ---------------------------------------------------------------- the admin's part
let adminBuilt = null;
function renderAdmin(a) {
  if (!adminBuilt) {
    adminWrap.hidden = false;
    const hd = h('header', 'st-admin-h', adminWrap);
    h('h2', '', hd, 'Admin');
    h('p', '', hd, 'Only you see this part: who comes back, how long they stay, and how the servers hold up.');
    const tilesEl = h('div', 'st-tiles st-tiles-a', adminWrap);
    const g = h('div', 'st-grid', adminWrap);
    adminBuilt = {
      tiles: tilesEl,
      signups: card(g, 'New accounts a day', '', 'st-third'),
      sessions: card(g, 'Session length', 'One player in one match', 'st-third'),
      loyalty: card(g, 'Matches played per player', '', 'st-third'),
      retention: card(g, 'Do new players come back?', 'Of each day\'s new players: back the next day, and within a week', 'st-half'),
      tick: card(g, 'Server tick time', 'Average and worst p99 a day (ms; a tick has 50)', 'st-half'),
      ping: card(g, 'Ping', 'Average ping (ms)', 'st-half'),
      builds: card(g, 'Each deploy', 'Matches played on every build', 'st-wide'),
      regulars: card(g, 'Regulars', 'Most hours played in this range', 'st-wide'),
    };
  }
  const A = adminBuilt;
  A.tiles.replaceChildren();
  const tile = (n, l, s = '') => {
    const t = h('div', 'st-tile', A.tiles);
    h('div', 'st-tile-n', t, n);
    h('div', 'st-tile-l', t, l);
    h('div', 'st-tile-s', t, s);
  };
  tile(fmt.int(a.actives.dau), 'Played today', 'last 24 hours');
  tile(fmt.int(a.actives.wau), 'Played this week', 'last 7 days');
  tile(fmt.int(a.actives.mau), 'Played this month', 'last 30 days');
  tile(`${a.actives.stickiness}%`, 'Stickiness', 'daily ÷ monthly players');
  tile(fmt.int(a.actives.accounts), 'Accounts', `${fmt.int(a.actives.accountsWeek)} new this week`);
  tile(`${fmt.one(a.sessions.medianMinutes)} min`, 'Median session', `mean ${fmt.one(a.sessions.meanMinutes)} min`);
  tile(`${a.bounce.pct}%`, 'Bounced', `of ${fmt.int(a.bounce.newPlayers)} new players: first match under 2 min`);

  barChart(A.signups, { labels: a.signups.map((x) => x.day), labelFormat: dayLabel, legend: false, series: [{ name: 'Accounts', values: a.signups.map((x) => x.n), color: C.amber }] });
  barChart(A.sessions, { labels: a.sessions.buckets.map((x) => x.label), legend: false, series: [{ name: 'Sessions', values: a.sessions.buckets.map((x) => x.n), color: C.moon }] });
  barChart(A.loyalty, { labels: a.loyalty.map((x) => x.bucket), labelFormat: (v, _i, long) => (long ? `${v} matches` : v), legend: false, series: [{ name: 'Players', values: a.loyalty.map((x) => x.players), color: C.blood }] });
  lineChart(A.retention, {
    labels: a.cohorts.map((x) => x.day),
    labelFormat: dayLabel,
    format: fmt.pct,
    series: [
      { name: 'Back next day', values: a.cohorts.map((x) => pctOf(x.d1, x.newPlayers)), color: C.amber },
      { name: 'Back within a week', values: a.cohorts.map((x) => pctOf(x.d7, x.newPlayers)), color: C.sick },
    ],
  });
  lineChart(A.tick, {
    labels: a.health.map((x) => x.day),
    labelFormat: dayLabel,
    format: fmt.one,
    series: [
      { name: 'Average', values: a.health.map((x) => x.tickMs), color: C.sick, area: true },
      { name: 'Worst p99', values: a.health.map((x) => x.tickP99), color: C.blood, dashed: true },
    ],
  });
  lineChart(A.ping, {
    labels: a.health.map((x) => x.day),
    labelFormat: dayLabel,
    series: [
      { name: 'Ping (ms)', values: a.health.map((x) => x.pingMs), color: C.amber },
    ],
  });
  table(A.builds, ['Build', 'First match', 'Matches', 'Avg length'], a.builds.map((b) => [b.build, dateText(b.first), fmt.int(b.matches), `${fmt.one(b.avgMinutes)} min`]));
  table(A.regulars, ['Player', 'Hours', 'Matches', 'Days played', 'First seen', 'Last seen'], a.regulars.map((r) => [r.name + (r.account ? ' ★' : ' (guest)'), fmt.one(r.hours), fmt.int(r.matches), fmt.int(r.days), dateText(r.firstSeen), ago(r.lastSeen)]));
}

// ---------------------------------------------------------------- asking the server
let loading = 0;
let timer = 0;
async function load(changed = false) {
  const n = ++loading;
  clearTimeout(timer);
  for (const k in rangeBtns) rangeBtns[k].classList.toggle('on', k === range);
  if (changed) root.classList.add('st-busy');
  try {
    const [pub, adm] = await Promise.all([
      fetch(serverPath(`/api/stats?range=${range}`)).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`the server said ${r.status}`)))),
      fetch(serverPath(`/api/stats/admin?range=${range}`), { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (n !== loading) return;
    err.hidden = true;
    if (!pub.enabled) {
      renderLive(pub.live);
      grid.hidden = true;
      bar.hidden = true;
      err.hidden = false;
      err.textContent = 'This server keeps no match records (it has no database), so there is nothing to count yet.';
    } else {
      renderPublic(pub);
      updated.textContent = `Updated ${new Date(pub.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    }
    if (adm) renderAdmin(adm);
  } catch (e) {
    if (n !== loading) return;
    err.hidden = false;
    err.textContent = `Could not load the numbers (${e.message}). Trying again shortly.`;
  } finally {
    if (n === loading) {
      root.classList.remove('st-busy');
      timer = setTimeout(load, REFRESH_MS);
    }
  }
}
load(true);
