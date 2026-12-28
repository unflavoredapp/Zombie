// The deathmatch's part of the screen (server/deathmatch.js): the two scores and the clock at the top, the class to come back as
// while we are dead, and who won. The campaign's own panels are out of the way meanwhile (ux-match.css, body.in-match).
import { el, svgEl } from './dom.js';
import { itemIcon, glyph } from './icons.js';
import { TDM, TEAMS } from '../../shared/deathmatch.js';
import { CQ, LEVEL_GAP, LETTERS, NOBODY, AT } from '../../shared/conquest.js';
import { GUNS, SIDEARMS, CAMOS, PERKS, ROUNDS, WHY, PAID, allowed, pvpInfo, rankName, opensAt, dashesOf } from '../../shared/pvp.js';
import { Deploy } from './deploy.js';
import { challenges } from '../net/pvpkit.js';
import { playerCard } from './playercard.js';
import { roundIcon } from './roundicon.js';
import { roundSays } from '../../shared/rounds.js';
import { ITEM_DEFS, WEAPONS } from '../../shared/defs.js';
import { rankIcon } from './ranks.js';
import { camoSwatch } from './armory.js';
import './ux-match.css';
import './ux-arcade.css';
import { killMark } from './killmark.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const MULTI = ['', '', 'Double kill', 'Triple kill', 'Quadra kill', 'Penta kill', 'Unstoppable']; // (within MULTI_S of each other: Game.ownKill)

export class MatchHud {
  constructor(parent) {
    this.root = el('div', 'match', parent);
    this.root.hidden = true;
    const bar = el('div', 'match-bar', this.root);
    this.sides = [0, 1].map((k) => {
      const s = el('div', `match-side s${k}`, bar);
      const name = el('span', 'match-name', s);
      const n = el('b', 'match-n', s, '0');
      const fill = el('i', 'match-fill', el('span', 'match-track', s));
      return { s, name, n, fill };
    });
    this.time = el('div', 'match-time', null, '');
    bar.insertBefore(this.time, this.sides[1].s);
    // Conquest: how the five flags stand under the score, and the one we are standing on
    this.flags = el('div', 'match-flags', this.root);
    this.pips = LETTERS.map((t) => {
      const p = el('div', 'match-flag', this.flags);
      const fill = el('i', '', p);
      el('b', '', p, t);
      return { p, fill };
    });
    this.away = el('div', 'match-away', this.root);
    this.away.hidden = true;
    this.taking = el('div', 'match-taking', this.root);
    this.takeT = el('span', '', this.taking);
    this.takeFill = el('i', '', el('div', 'match-take-bar', this.taking));
    // what a kill of ours says, one over the other, under the crosshair
    this.pops = el('div', 'match-pops', this.root);
    // both teams, best first: held up with the player list's key, and at the end
    this.board = el('div', 'match-board', this.root);
    this.board.hidden = true;
    this.halves = [0, 1].map((k) => {
      const h = el('div', `match-half s${k}`, this.board);
      const top = el('div', 'match-row head', h);
      const name = el('span', 'match-r-n', top);
      const cols = ['Ping', 'Kills', 'Assists', 'Deaths', 'Revives', 'Flags'].map((t) => el('span', t === 'Flags' ? 'flg' : t === 'Revives' ? 'rev' : '', top, t));
      return { h, name, flags: cols[5], rows: el('div', 'match-rows', h) };
    });
    this.dead = el('div', 'match-dead', this.root);
    this.by = el('div', 'match-by', this.dead);
    this.kcCard = el('div', 'match-kc-card', this.dead);
    this.kcS = el('div', 'kc-keys'); // (what the keys do, under the card: of the kill cam, or of the replays at the end)
    this.deadT = el('div', 'match-dead-t', this.dead);
    // the kill cam's bars over and under the picture
    this.kc = el('div', 'match-kc', this.root);
    // (as a recorder shows it: the title over a bar that runs with the replay, a frame, how long there is of it left, the keys; where we were)
    el('i', 'kc-lines', this.kc);
    this.kcT = el('b', 'kc-t', this.kc, 'Kill cam');
    this.kcBar = el('i', '', el('div', 'kc-bar', this.kc));
    const frame = el('div', 'kc-frame', this.kc);
    for (const k of ['a', 'b', 'c', 'd']) el('i', k, frame);
    this.kcRec = el('span', 'kc-rec', frame, 'Replay');
    this.kcLeft = el('span', 'kc-left', frame, '');
    this.kcYou = el('span', 'kc-you', this.kc, 'You');
    this.kcGun = el('div', 'kc-gun', this.kc);
    this.kc.hidden = true;
    // the end of a match: whose replay it is, and the MVP's own card
    this.mvp = el('div', 'match-mvp', this.root);
    this.mvp.hidden = true;
    this.kit = el('div', 'match-kit', this.dead);
    const row = el('div', 'match-classes', this.kit);
    this.cards = GUNS.map((c, k) => {
      const d = el('div', 'match-class', row);
      el('span', 'kbd', d, String(k + 1));
      el('i', 'match-ico', d).innerHTML = itemIcon(c.gun);
      el('b', '', d, c.name);
      el('span', 'match-c-sub', d, c.level > 1 ? `Level ${c.level}` : c.blurb);
      d.addEventListener('click', () => this.onKit?.(k + 1));
      return d;
    });
    const more = el('div', 'match-more', this.kit);
    [this.sideT, this.camoT, this.roundT, this.perkT] = ['9', 'C', 'X', 'V'].map((k) => {
      const d = el('div', '', more);
      el('span', 'kbd', d, k);
      d.addEventListener('click', () => this.onKit?.(k === '9' ? 9 : k));
      return { t: el('span', '', d, ''), sw: el('i', 'match-sw', d) };
    });
    this.sideT.sw.hidden = this.perkT.sw.hidden = true;
    const at = el('div', '', more);
    el('span', 'kbd', at, '0');
    this.atT = { row: at, t: el('span', '', at, '') };
    this.deploy = new Deploy(this.root, this.kit, (at, id) => this.onDeploy?.(at, id));
    this.end = el('div', 'match-end', this.root);
    this.endT = el('div', 'match-end-t', this.end);
    this.endS = el('div', 'match-end-s', this.end);
    this.key = '';
  }

  // m: the match as the server tells it (Connection.match), me: our id, alive, left: s on the clock, dead: s we have been, best: who
  // has the most kills { name, kills, mine }
  // xp: our PvP XP; kit: what we asked to come back with. killer: who put us down { name, color, gun, head }, or null. players: everybody, id -> { name, kills, ping }; board: is it held up
  update(m, { me, alive, left, dead, best, killer, players, board, xp, kit, front, area, spots, here, spawnAt, mate = '', medic = -1, cam = false, replay = null, kitOpen = false, again = false, deploy = null, talking = null , home = 0, tape = null }) {
    const on = !!m;
    if (this.root.hidden === on) {
      this.root.hidden = !on;
      document.body.classList.toggle('in-match', on);
    }
    document.body.classList.toggle('in-front', !!m?.conquest);
    this.deploy.update(on && !!deploy, deploy);
    if (!deploy && this.kit.parentElement !== this.dead) this.dead.append(this.kit);
    if (!on) return;
    // (a free-for-all: ours on the left, on the right whoever leads, or is next behind us)
    let rival = null;
    if (m.ffa) for (const [id, p] of players) if (id !== me && m.teams.has(id) && (!rival || p.kills > rival.kills)) rival = p;
    const score = m.ffa ? [players.get(me)?.kills | 0, rival?.kills | 0] : m.score;
    const goal = m.conquest ? CQ.TICKETS : m.ffa ? TDM.FFA_KILLS : TDM.KILLS;
    const { level } = pvpInfo(xp);
    const has = allowed(kit, level, challenges());
    const mine = m.ffa ? 0 : m.teams.get(me)?.team ?? 0;
    const t = clock(Math.max(0, Math.ceil(left)));
    this._board(m, me, mine, players, (board || m.over) && !replay && !(m.over && this.waitFor()), talking); // (every frame: it has a key of its own)
    this._away(m.conquest && !m.over && alive ? area : null, here);
    this._front(m.conquest && !m.over ? front : null, mine, spots, here, alive);
    const back = Math.max(0, Math.ceil((m.conquest ? CQ.RESPAWN : TDM.RESPAWN) - dead));
    if (!m.over) this.overT = performance.now();
    this._tape(tape);
    const key = [kitOpen, again, !!deploy, replay?.stage, replay?.id, m.over && this.waitFor(), home, score, rival?.name, m.over, m.won, t, alive, back, has.gun, has.side, has.camo, has.perk, has.round, mate, medic, cam, killer?.m, xp, mine, best?.name, best?.kills, killer?.name, spawnAt, front?.[spawnAt]?.owner].join();
    if (key === this.key) return;
    this.key = key;
    // (ours on the left, whichever it is)
    [mine, 1 - mine].forEach((team, k) => {
      const S = this.sides[k];
      S.s.style.setProperty('--team', TEAMS[team].color);
      S.name.textContent = m.ffa ? (k ? (rival?.name || '').replace(/ \[BOT\]$/, '') : 'You') : k ? TEAMS[team].name : `${TEAMS[team].name} · you`;
      S.n.textContent = String(score[team]);
      S.fill.style.width = `${Math.min(100, (score[team] / goal) * 100)}%`;
    });
    this.time.textContent = t;
    this.time.classList.toggle('low', left < 30);
    this.dead.hidden = (alive && !kitOpen) || m.over || !!deploy;
    this.dead.classList.toggle('kit', kitOpen);
    this.kcS.textContent = '';
    this.kcS.hidden = !cam && !replay;
    for (const [k, t] of [again && replay?.stage !== 'card' && ['R', 'Watch again'], ['Space', 'Skip']].filter(Boolean)) {
      const d = el('span', '', this.kcS);
      el('span', 'kbd', d, k);
      el('em', '', d, t);
    }
    const gun = replay ? replay.stage !== 'card' && replay.gun : cam && killer?.gun;
    this.kcGun.hidden = !gun;
    if (gun) {
      this.kcGun.textContent = '';
      el('b', '', this.kcGun, ITEM_DEFS[gun]?.name || '');
      if (!replay && killer?.m > 1) el('em', '', el('strong', '', this.kcGun, String(killer.m)), ' m');
      if (!replay && killer?.head) el('span', '', this.kcGun, 'Headshot');
      el('i', 'match-ico', this.kcGun).innerHTML = itemIcon(gun);
    }
    this.pops.hidden = replay ? replay.stage === 'card' : !alive || m.over;
    this.by.hidden = !killer;
    this.kc.hidden = !cam && !replay;
    this._replay(replay);
    if (replay) this.mvp.append(this.kcS);
    else this.dead.insertBefore(this.kcS, this.kcCard.nextSibling);
    this.dead.classList.toggle('cam', !!cam);
    document.body.classList.toggle('in-killcam', (!!cam && !m.over) || !!replay);
    this.kcCard.hidden = !killer;
    if (killer) {
      this.by.textContent = '';
      el('span', '', this.by, 'Killed by');
      if (killer.gun) {
        el('i', 'match-ico', this.by).innerHTML = itemIcon(killer.gun);
        el('span', '', this.by, `${ITEM_DEFS[killer.gun]?.name || ''}${killer.m > 1 ? ` · ${killer.m} m` : ''}`);
      }
      if (killer.round && WEAPONS[killer.gun] && !WEAPONS[killer.gun].melee) {
        const r = el('span', 'match-by-round', this.by);
        el('i', '', r).innerHTML = roundIcon(killer.round);
        el('span', '', r, ROUNDS[killer.round].name);
      }
      if (killer.head) el('span', 'match-head', this.by, 'headshot');
      playerCard(this.kcCard, killer);
    }
    const when = medic >= 0 ? `Medic ${medic} m away · back in ${Math.max(1, back)}` : back > 0 ? `Back in ${back}` : 'Coming in';
    this.deadT.textContent = alive ? 'From your next life · B close' : [when, !cam && again && 'R watch again', !m.conquest && `B ${kitOpen ? 'close' : 'loadout'}`].filter(Boolean).join(' · ');
    this.cards.forEach((c, k) => {
      c.classList.toggle('on', k === has.gun);
      c.classList.toggle('locked', GUNS[k].level > level);
    });
    this.sideT.t.textContent = `Sidearm: ${SIDEARMS[has.side].name}`;
    this.camoT.t.textContent = `Camo: ${CAMOS[has.camo].name}`;
    this.roundT.t.textContent = `Rounds: ${ROUNDS[has.round].name} · ${roundSays(has.round, GUNS[has.gun].gun)}`;
    this.roundT.sw.innerHTML = roundIcon(has.round);
    this.perkT.t.textContent = `Perk: ${PERKS[has.perk].name}`;
    this.camoT.sw.style.background = camoSwatch(CAMOS[has.camo]);
    this.atT.row.hidden = true; // (picked on the deploy screen)
    this.atT.t.textContent = `Come back at: ${spawnAt === AT.MATE ? `beside ${mate.replace(/ \[BOT\]$/, '')}` : spawnAt === AT.BASE ? 'the base' : front?.[spawnAt]?.owner === mine ? `${LETTERS[spawnAt]} · ${FLAG_NAMES[spawnAt]}` : 'the nearest flag to the fighting'}`;
    this.end.hidden = !m.over || !!replay;
    if (m.over) {
      this.endT.textContent = m.won < 0 ? 'Draw' : m.won === (m.ffa ? me : mine) ? 'Victory' : 'Defeat';
      this.endT.style.color = m.won < 0 ? '' : TEAMS[m.ffa ? (m.won === me ? 0 : 1) : m.won].color;
      this.endS.textContent = `${m.ffa ? `${rankName(level)} · level ${level}` : `${m.score[mine]} to ${m.score[1 - mine]}`}${best ? ` · most kills: ${best.mine ? 'you' : best.name}, ${best.kills}` : ''} ${again ? ' · R watch the best play again' : ''} · ${home > 0 ? `main menu in ${home}` : 'next match in a moment'}${home > 0 ? ' · Enter to go now' : ''}`;
    }
  }

  // a moment of the result alone before the replays come (server/deathmatch.js HOLD), and no longer than that if none do
  waitFor() {
    return performance.now() - (this.overT || 0) < 2600;
  }

  // the replays at a match's end (game/matchreplay.js show): the last kill, the MVP, their best play
  _replay(r) {
    this.mvp.hidden = !r;
    this.kcT.textContent = !r ? 'Kill cam' : r.stage === 'final' ? 'Final kill' : r.stage === 'card' ? 'Most valuable player' : 'Best play';
    if (!r) return;
    this.mvp.className = `match-mvp ${r.stage}`;
    this.mvp.textContent = '';
    if (r.stage === 'card') el('div', 'match-mvp-t', this.mvp, r.mine ? 'You are the MVP' : 'MVP');
    playerCard(el('div', 'match-kc-card', this.mvp), r);
    if (r.stage === 'final') return;
    const row = el('div', 'match-mvp-n', this.mvp);
    const n = r.stage === 'mvp' ? [[r.kills, r.kills === 1 ? 'kill' : 'kills'], [r.heads, r.heads === 1 ? 'headshot' : 'headshots']] : [[r.best.kills, 'kills'], [r.best.deaths, 'deaths'], [r.best.takes, 'flags'], [r.best.revives, 'revives'], [r.best.pts, 'XP']];
    for (const [v, t] of n) {
      if (!v && t !== 'kills' && t !== 'deaths') continue;
      const d = el('div', '', row);
      el('b', '', d, v.toLocaleString('en-US'));
      el('span', '', d, t);
    }
  }
  // the tape: { left (s), done (0..1), you: [x, y] in the picture as fractions, or null, still }
  _tape(t) {
    if (!t) return;
    const s = Math.max(0, t.left);
    this.kcLeft.textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;
    this.kcBar.style.transform = `scaleX(${t.done.toFixed(4)})`;
    this.kcRec.classList.toggle('still', !!t.still);
    this.kcYou.hidden = !t.you;
    if (t.you) this.kcYou.style.transform = `translate(${(t.you[0] * 100).toFixed(2)}vw, ${(t.you[1] * 100).toFixed(2)}vh) translate(-50%, -100%)`;
  }
  // a kill in a replay, called out as it was to whoever made it
  replayKill(name, color, how) {
    this.rk = performance.now() - (this.rkT || 0) < 4000 ? (this.rk || 0) + 1 : 1;
    this.rkT = performance.now();
    this.kill(name, color, { ...how, multi: this.rk });
  }

  // off the ground the battle is fought on: how long is left to come back onto it (the server counts the same)
  _away(area, here) {
    const out = area && (here.x < area[0] || here.z < area[1] || here.x > area[2] || here.z > area[3]);
    const now = performance.now() / 1000;
    if (!out) this.awayT = now;
    if (this.away.hidden === !!out) this.away.hidden = !out;
    const left = out ? String(Math.max(0, Math.ceil(CQ.AWAY - (now - this.awayT)))) : '';
    if (left !== this.awayKey) this.away.textContent = out ? `Get back to the terminal: ${left}` : '';
    this.awayKey = left;
  }

  _front(front, mine, spots, here, alive) {
    this.names = spots?.map((s) => s.name);
    if (this.flags.hidden === !!front) this.flags.hidden = !front;
    let on = null;
    front?.forEach((f, k) => {
      const { p, fill } = this.pips[k];
      const side = f.take < 0 ? 0 : 1;
      const key = `${f.owner}|${f.take}|${f.held}|${mine}`;
      if (this.pips[k].key !== key) {
        this.pips[k].key = key;
        p.style.setProperty('--team', f.owner === NOBODY ? '#c9c4b4' : TEAMS[f.owner].color);
        p.classList.toggle('none', f.owner === NOBODY);
        p.classList.toggle('held', f.held);
        fill.style.background = TEAMS[side].color;
        fill.style.height = `${Math.abs(f.take)}%`;
      }
      if (alive && spots && Math.hypot(spots[k].x - here.x, spots[k].z - here.z) < CQ.RADIUS && Math.abs(spots[k].y - here.y) < LEVEL_GAP) on = [f, k];
    });
    const key = on ? `${on[1]}|${on[0].take}|${on[0].held}|${on[0].owner}` : '';
    if (key === this.takeKey) return;
    this.takeKey = key;
    this.taking.hidden = !on;
    if (!on) return;
    const [f, k] = on;
    const full = f.owner === mine && Math.abs(f.take) === 100;
    this.takeT.textContent = `${LETTERS[k]} · ${this.names?.[k] || ''}: ${f.held ? 'contested' : full ? 'ours' : f.owner === 1 - mine ? 'pulling theirs down' : 'taking it'}`;
    this.takeFill.style.width = `${Math.abs(f.take)}%`;
    this.takeFill.style.background = TEAMS[f.take < 0 ? 0 : 1].color;
  }

  // a kill of ours: who, and what it makes it (several at once, a run of them without dying)
  kill(name, color, { head = false, multi = 1, streak = 1, kind = 'gun' } = {}) {
    this.mark?.remove();
    this.mark = el('div', 'match-mark');
    this.mark.innerHTML = killMark(head ? 'head' : kind, multi);
    const mark = this.mark;
    setTimeout(() => mark.remove(), 1900);
    const row = el('div', 'match-pop');
    el('span', '', row, head ? 'Headshot ' : 'Eliminated ');
    el('b', '', row, name).style.color = color;
    this.pops.prepend(row);
    const big = MULTI[Math.min(multi, MULTI.length - 1)] || (streak >= 5 && streak % 5 === 0 ? `${streak} in a row` : '');
    if (big) {
      this.pops.querySelector('.big')?.remove();
      const b = el('div', `match-pop big m${Math.min(6, multi)}`, null, big);
      this.pops.prepend(b);
    }
    this.pops.prepend(mark);
    while (this.pops.childElementCount > 5) this.pops.lastElementChild.remove();
    for (const e of [row, big && this.pops.querySelector('.big')]) if (e) setTimeout(() => e.remove(), 2200);
  }

  // XP that came in (EVT.PAID), why: shared/pvp.js. A kill's goes onto the line that says who, a multi-kill's onto the big one, and
  // the rest have a line of their own
  gain(n, why = 0) {
    const row = why === WHY.MULTI ? this.pops.querySelector('.big:not(.paid)') : why <= WHY.HEAD ? this.pops.querySelector('.match-pop:not(.big):not(.paid)') : null;
    if (row) {
      row.classList.add('paid');
      return void el('em', '', row, ` +${n}`);
    }
    const e = el('div', 'match-pop paid own');
    el('span', '', e, PAID[why] || 'XP');
    el('em', '', e, ` +${n}`);
    this.pops.prepend(e);
    setTimeout(() => e.remove(), 2600);
  }
  // a new level: its badge, its name and what it opens, under the score
  rankUp(level) {
    this.up?.remove();
    const e = (this.up = el('div', 'match-up', this.root));
    el('i', '', e).innerHTML = rankIcon(level, 0);
    const t = el('div', '', e);
    el('b', '', t, rankName(level));
    const open = opensAt(level);
    el('span', '', t, open.length ? `Unlocked: ${open.join(', ')}` : `PvP level ${level}`);
    setTimeout(() => e.remove(), 5000);
  }

  // (as it is played, with the list's key held, and the whole of it at the end, once the replays are over)
  _board(m, me, mine, players, on, talking) {
    if (this.board.hidden === !!on) this.board.hidden = !on;
    this.root.classList.toggle('tally', !!on && m.over);
    this.board.className = `match-board${m.conquest ? ' big flags' : ''}${m.ffa ? ' ffa' : ''}${m.over ? ' final' : ''}`;
    if (!on || !players) return void (this.bkey = '');
    const list = [];
    for (const [id, t] of m.teams) {
      const p = players.get(id);
      if (p) list.push({ id, team: m.ffa ? 0 : t.team, level: t.level, dashes: t.dashes, name: p.name, kills: p.kills | 0, deaths: t.deaths, assists: t.assists, revives: t.revives, takes: t.takes, talk: !!talking?.(id), ping: /\[BOT\]$/.test(p.name) ? 'bot' : Math.round(p.ping || 0) });
    }
    list.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
    const key = JSON.stringify([list.map((p) => ({ ...p, ping: p.ping === 'bot' ? 0 : Math.round(p.ping / 10) })), m.score]);
    if (key === this.bkey) return;
    this.bkey = key;
    [mine, 1 - mine].forEach((team, k) => {
      const H = this.halves[k];
      H.h.style.setProperty('--team', TEAMS[team].color);
      H.h.hidden = m.ffa && k === 1;
      H.name.textContent = m.ffa ? 'Free-for-all' : `${TEAMS[team].name} · ${m.score[team]}`;
      H.rows.textContent = '';
      for (const p of list) if (p.team === team) {
        const row = el('div', 'match-row' + (p.id === me ? ' me' : ''), H.rows);
        const n = el('span', 'match-r-n', row);
        const b = el('i', 'match-rank', n);
        if (p.level) b.innerHTML = rankIcon(p.level, p.dashes);
        el('b', 'match-r-lv', n, String(p.level || ''));
        el('span', '', n, p.name.replace(/ \[BOT\]$/, ''));
        if (p.ping === 'bot') el('small', '', n, 'Bot');
        else svgEl('i', `match-mic${p.talk ? ' on' : ''}`, n, glyph('mic')).title = p.talk ? 'Talking' : 'Voice';
        el('span', '', row, p.ping === 'bot' ? '-' : String(p.ping));
        for (const v of [p.kills, p.assists, p.deaths]) el('span', '', row, String(v | 0));
        if (!m.ffa) el('span', 'rev', row, String(p.revives | 0));
        if (m.conquest) el('span', 'flg', row, String(p.takes | 0));
      }
    });
  }
}
