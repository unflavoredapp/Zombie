// The deathmatch's part of the screen (server/deathmatch.js): the two scores and the clock at the top, the class to come back as
// while we are dead, and who won. The campaign's own panels are out of the way meanwhile (ux-match.css, body.in-match).
import { flagImg } from './flags.js';
import { Deploy } from './deploy.js';
import { setName, el, svgEl } from './dom.js';
import { itemIcon, glyph } from './icons.js';
import { TDM, TEAMS } from '../../shared/deathmatch.js';
import { SND } from '../../shared/bomb.js';
import { DEM } from '../../shared/demolition.js';
import { num } from './format.js';
import { GUNS, SIDEARMS, CAMOS, PERKS, ROUNDS, allowed, pvpInfo, rankName, opensAt, dinarFor } from '../../shared/pvp.js';
import { challenges } from '../net/pvpkit.js';
import { playerCard } from './playercard.js';
import { glyphLeg } from './monitoricon.js';
import { killMark } from './killmark.js';
import { roundIcon } from './roundicon.js';
import { loadedIn } from '../../shared/rounds.js';
import { ITEM_DEFS, WEAPONS } from '../../shared/defs.js';
import { rankIcon } from './ranks.js';

import './ux-match.css';
import './ux-arcade.css';
import { KillPop } from './killpop.js';
import './ux-killpop.css';

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class MatchHud {
  constructor(parent) {
    this.root = el('div', 'match', parent);
    this.root.hidden = true;
    const bar = el('div', 'match-bar', this.root);
    this.sides = [0, 1].map((k) => {
      const s = el('div', `match-side s${k}`, bar);
      const flag = el('i', 'match-flag-i', s);
      const name = el('span', 'match-name', s);
      const n = el('b', 'match-n', s, '0');
      const fill = el('i', 'match-fill', el('span', 'match-track', s));
      return { s, flag, name, n, fill };
    });
    this.time = el('div', 'match-time', null, '');
    bar.insertBefore(this.time, this.sides[1].s);
    this.tag = el('div', 'match-tag', this.root); // (one's own ankle monitor)
    this.tag.hidden = true;
    el('i', '', this.tag).innerHTML = glyphLeg;
    this.tagT = el('span', '', this.tag);
    this.hot = el('div', 'match-hot', this.root); // (the hot zone: where, and for how long)
    // what a kill of ours says and pays, under the crosshair
    this.pops = new KillPop(this.root);
    // both teams, best first: held up with the player list's key, and at the end
    this.board = el('div', 'match-board', this.root);
    this.board.hidden = true;
    const over = el('div', 'match-b-top', this.board);
    this.bWhat = el('b', '', over, '');
    this.bGoal = el('span', '', over, '');
    this.halves = [0, 1].map((k) => {
      const h = el('div', `match-half s${k}`, this.board);
      const top = el('div', 'match-row head', h);
      const cell = el('span', 'match-r-n', top), flag = el('i', 'match-h-flag', cell), name = el('span', '', cell);
      const cols = ['Ping', 'Kills', 'Assists', 'Deaths', 'Revives', 'Flags'].map((t) => el('span', t === 'Flags' ? 'flg' : t === 'Revives' ? 'rev' : '', top, t));
      return { h, flag, name, flags: cols[5], rows: el('div', 'match-rows', h) };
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
    this.kcFell = el('em', '', this.kcBar.parentNode); // (where on it one falls)
    this.kcXh = el('div', 'kc-xh', this.kc); // (where they aim, as they had it)
    for (const k of ['t', 'b', 'l', 'r']) el('i', k, this.kcXh);
    this.kcYou = el('span', 'kc-you', this.kc);
    el('b', '', this.kcYou, 'You');
    this.kcHp = el('i', '', el('u', '', this.kcYou));
    this.kcVic = el('span', 'kc-vic', frame, '');
    this.kcGun = el('div', 'kc-gun', this.kc); // (what with, at the left; at the right how: how far, how many hits, to the head, what was loaded)
    this.kcHow = el('div', 'kc-how', this.kc);
    this.kc.hidden = true;
    // the end of a match: whose replay it is, and the MVP's own card
    this.mvp = el('div', 'match-mvp', this.root);
    this.mvp.hidden = true;
    this.kit = el('div', 'match-kit');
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
    this.wears = el('div', 'match-wears', this.kit);
    this.deploy = new Deploy(this.root);
    this.end = el('div', 'match-end', this.root);
    this.endT = el('div', 'match-end-t', this.end);
    this.endS = el('div', 'match-end-s', this.end);
    this.key = '';
  }

  // m: the match as the server tells it (Connection.match), me: our id, alive, left: s on the clock, dead: s we have been, best: who
  // has the most kills { name, kills, mine }
  // xp: our PvP XP; kit: what we asked to come back with. killer: who put us down { name, color, gun, head }, or null. players: everybody, id -> { name, kills, ping }; board: is it held up
  update(m, { me, alive, left, dead, best, killer, players, board, xp, kit, medic = -1, cam = false, replay = null, again = false, deploy = null, talking = null , home = 0, tape = null, eyes = false, hot = null, tagged = null }) {
    const on = !!m;
    if (this.root.hidden === on) {
      this.root.hidden = !on;
      document.body.classList.toggle('in-match', on);
    }
    this.deploy.update(on ? deploy : null);
    if (on) this.pops.xp(xp);
    // (what this match has paid us so far)
    if (!on || (this.wasOver && !m.over)) this.got = 0;
    this.wasOver = on && !!m.over;
    if (!on) return;
    // (a free-for-all: ours on the left, on the right whoever leads, or is next behind us)
    let rival = null;
    if (m.ffa) for (const [id, p] of players) if (id !== me && m.teams.has(id) && (!rival || p.kills > rival.kills)) rival = p;
    const score = m.ffa ? [players.get(me)?.kills | 0, rival?.kills | 0] : m.score;
    const goal = m.demo ? DEM.WIN : m.bomb ? SND.WIN : m.ffa ? TDM.FFA_KILLS : TDM.KILLS;
    const { level } = pvpInfo(xp);
    const has = allowed(kit, level, challenges());
    const mine = m.ffa ? 0 : m.teams.get(me)?.team ?? 0;
    const t = clock(Math.max(0, Math.ceil(left)));
    this._board(m, me, mine, players, (board || m.over) && !replay && !(m.over && this.waitFor()), talking); // (every frame: it has a key of its own)
    const back = Math.max(0, Math.ceil(TDM.RESPAWN - dead));
    if (!m.over) this.overT = performance.now();
    this._tape(tape);
    this.tag.hidden = !tagged || m.over;
    if (tagged) {
      const say = `You are wearing an ankle monitor: everybody sees where you are · ${tagged.left}`;
      if (this.tagT.textContent !== say) this.tagT.textContent = say;
    }
    this.hot.hidden = !hot || !alive;
    const hk = hot && `${hot.name}${hot.left}${hot.inside}${hot.fresh}`;
    if (hk && hk !== this.hotKey) {
      this.hotKey = hk;
      this.hot.className = `match-hot${hot.inside ? ' in' : ''}${hot.fresh ? ' fresh' : ''}`;
      this.hot.textContent = '';
      el('b', '', this.hot, 'x2');
      el('span', '', this.hot, hot.inside ? 'You are in it: kills count double' : `Hot zone: ${hot.name}`);
      el('em', '', this.hot, clock(hot.left));
    }
    const key = [eyes, again, !!deploy, replay?.stage, replay?.id, m.over && this.waitFor(), home, score, rival?.name, m.over, m.won, t, tape?.hits?.n, alive, back, has.gun, has.side, has.camo, has.perk, has.round, has.att, medic, cam, killer?.m, xp, mine, best?.name, best?.kills, killer?.name].join();
    if (key === this.key) return;
    this.key = key;
    // (ours on the left, whichever it is)
    [mine, 1 - mine].forEach((team, k) => {
      const S = this.sides[k];
      S.s.style.setProperty('--team', TEAMS[team].color);
      const label = m.ffa ? (k ? (rival?.name || '') : 'You') : k ? TEAMS[team].name : `${TEAMS[team].name} · you`;
      setName(S.name, label);
      // (each under its own sign; in a free-for-all nobody has one)
      if (S.team !== (m.ffa ? -1 : team)) (S.team = m.ffa ? -1 : team), (S.flag.innerHTML = m.ffa ? '' : flagImg(team));
      S.n.textContent = String(score[team]).padStart(3, '0');
      S.fill.style.width = `${Math.min(100, (score[team] / goal) * 100)}%`;
    });
    this.root.classList.toggle('alone', !!m.ffa);
    this.time.textContent = '';
    el('b', '', this.time, m.demo ? 'Demolition' : m.bomb ? 'Search and Destroy' : m.ffa ? 'Free-for-all' : 'Team Deathmatch');
    el('em', '', this.time, String(goal));
    el('span', '', this.time, t.padStart(5, '0'));
    this.time.classList.toggle('low', left < 30);
    this.dead.hidden = alive || m.over || !!deploy || eyes;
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
      el('span', '', this.kcGun, `${replay ? 'With' : 'Killed with'}: ${ITEM_DEFS[gun]?.name || ''}`);
      el('i', 'match-ico', this.kcGun).innerHTML = itemIcon(gun);
    }
    this.kcHow.textContent = '';
    if (cam && killer && !replay) {
      const hits = tape?.hits?.n || 0, load = loadedIn(killer, killer.gun), tile = (cls, t, text, art = '') => {
        const d = el('div', cls, this.kcHow);
        if (art) el('i', '', d).innerHTML = art;
        else el('b', '', d, t);
        el('span', '', d, text);
      };
      if (killer.m > 1) tile('', `${killer.m} m`, 'Distance');
      if (hits) tile('', String(hits), hits === 1 ? 'Hit' : 'Hits');
      if (killer.head) tile('head', '', 'Headshot', killMark('head').replace('viewBox="0 0 160 92"', 'viewBox="46 0 68 76"'));
      if (load && WEAPONS[killer.gun] && !WEAPONS[killer.gun].melee) tile('', '', ROUNDS[load].name, roundIcon(load));
    }
    this.kcVic.textContent = cam && !replay ? `Victim: ${players.get(me)?.name || 'you'}` : '';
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
      const load = loadedIn(killer, killer.gun);
      if (load && WEAPONS[killer.gun] && !WEAPONS[killer.gun].melee) {
        const r = el('span', 'match-by-round', this.by);
        el('i', '', r).innerHTML = roundIcon(load);
        el('span', '', r, ROUNDS[load].name);
      }
      if (killer.head) el('span', 'match-head', this.by, 'headshot');
      if (killer.left) el('span', '', this.by, `had ${killer.left} health left`); // (so that one knows whether one's own rounds told)
      playerCard(this.kcCard, killer);
    }
    const when = m.lives ? 'Out until the next round' : medic >= 0 ? `Medic ${medic} m away · back in ${Math.max(1, back)}` : back > 0 ? `Back in ${back}` : 'Coming in';
    this.deadT.textContent = [when, !cam && again && 'R watch again'].filter(Boolean).join(' · ');
    this.cards.forEach((c, k) => {
      c.classList.toggle('on', k === has.gun);
      c.classList.toggle('locked', GUNS[k].level > level);
    });
    this.wears.textContent = [`${SIDEARMS[has.side].name} sidearm`, `${CAMOS[has.camo].name} camo`, `${ROUNDS[has.round].name} bullets`, PERKS[has.perk].name].join(' · ');
    this.end.hidden = !m.over || !!replay;
    if (m.over) {
      this.endT.textContent = m.won < 0 ? 'Draw' : m.won === (m.ffa ? me : mine) ? 'Victory' : 'Defeat';
      this.endT.style.color = m.won < 0 ? '' : TEAMS[m.ffa ? (m.won === me ? 0 : 1) : m.won].color;
      this.endS.textContent = `${m.ffa ? `${rankName(level)} · level ${level}` : `${m.score[mine]} to ${m.score[1 - mine]}`}${best ? ` · most kills: ${best.mine ? 'you' : best.name}, ${best.kills}` : ''}${this.got ? ` · +${num(this.got)} XP · +${num(dinarFor(this.got))} Dinar` : ''} ${again ? ' · R watch the best play again' : ''} · ${home > 0 ? `main menu in ${home}` : 'next match in a moment'}${home > 0 ? ' · Enter to go now' : ''}`;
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
    const n = r.stage === 'mvp' ? [[r.kills, r.kills === 1 ? 'kill' : 'kills'], [r.heads, r.heads === 1 ? 'headshot' : 'headshots']] : [[r.best.kills, 'kills'], [r.best.deaths, 'deaths'], [r.best.takes, 'bombs'], [r.best.revives, 'revives'], [r.best.pts, 'XP']];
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
    this.kcFell.hidden = t.fell === undefined;
    if (t.fell !== undefined) this.kcFell.style.left = `${(t.fell * 100).toFixed(2)}%`;
    this.kcXh.hidden = t.aim || t.still || !(t.eyes || t.hits);
    if (t.hp !== undefined && t.hp !== this.hpWas) (this.hpWas = t.hp), (this.kcHp.style.width = `${Math.max(0, Math.min(100, t.hp))}%`), this.kcYou.classList.toggle('down', !t.hp);
    this.kcYou.hidden = !t.you;
    if (t.you) this.kcYou.style.transform = `translate(${(t.you[0] * 100).toFixed(2)}vw, ${(t.you[1] * 100).toFixed(2)}vh) translate(-50%, -100%)`;
  }
  // a kill in a replay, called out as it was to whoever made it
  replayKill(name, color, how) {
    this.rk = performance.now() - (this.rkT || 0) < 4000 ? (this.rk || 0) + 1 : 1;
    this.rkT = performance.now();
    this.kill(name, color, { ...how, multi: this.rk });
  }

  // a kill of ours, and XP that came in (EVT.PAID): killpop.js
  kill(name, color, how) {
    this.pops.kill(name, color, how);
  }
  gain(n, why = 0) {
    this.got = (this.got || 0) + n;
    this.pops.gain(n, why);
  }
  // a new level: its badge, its name and what it opens, under the score
  rankUp(level) {
    this.up?.remove();
    const e = (this.up = el('div', 'match-up', this.root));
    el('i', '', e).innerHTML = rankIcon(level, 0);
    const t = el('div', '', e);
    el('b', '', t, rankName(level));
    const open = opensAt(level);
    el('span', '', t, open.length ? `In the shop: ${open.join(', ')}` : `PvP level ${level}`);
    setTimeout(() => e.remove(), 5000);
  }

  // (as it is played, with the list's key held, and the whole of it at the end, once the replays are over)
  _board(m, me, mine, players, on, talking) {
    if (this.board.hidden === !!on) this.board.hidden = !on;
    this.root.classList.toggle('tally', !!on && m.over);
    this.board.className = `match-board${m.ffa ? ' ffa' : ''}${m.over ? ' final' : ''}`;
    if (!on || !players) return void (this.bkey = '');
    const list = [];
    for (const [id, t] of m.teams) {
      const p = players.get(id);
      if (p) list.push({ id, team: m.ffa ? 0 : t.team, level: t.level, dashes: t.dashes, tag: !!t.tag, name: p.name, kills: p.kills | 0, deaths: t.deaths, assists: t.assists, revives: t.revives, takes: t.takes, talk: !!talking?.(id), ping: Math.round(p.ping || 0) });
    }
    list.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
    const key = JSON.stringify([list.map((p) => ({ ...p, ping: Math.round(p.ping / 10) })), m.score]);
    if (key === this.bkey) return;
    this.bkey = key;
    [this.bWhat.textContent, this.bGoal.textContent] = this.what?.() || ['', ''];
    [mine, 1 - mine].forEach((team, k) => {
      const H = this.halves[k];
      H.h.style.setProperty('--team', TEAMS[team].color);
      H.h.hidden = m.ffa && k === 1;
      if (H.flag) H.flag.innerHTML = m.ffa ? '' : flagImg(team);
      H.name.textContent = m.ffa ? 'Free-for-all' : `${TEAMS[team].name} · ${m.score[team]}`;
      H.rows.textContent = '';
      for (const p of list) if (p.team === team) {
        const row = el('div', 'match-row' + (p.id === me ? ' me' : ''), H.rows);
        const n = el('span', 'match-r-n', row);
        const b = el('i', 'match-rank', n);
        if (p.level) b.innerHTML = rankIcon(p.level, p.dashes);
        el('b', 'match-r-lv', n, String(p.level || ''));
        el('span', 'match-r-name', n, p.name);
        if (p.tag) {
          const i = el('i', 'match-mon', n);
          i.innerHTML = glyphLeg;
          i.title = 'Wears an ankle monitor';
        }
        svgEl('i', `match-mic${p.talk ? ' on' : ''}`, n, glyph('mic')).title = p.talk ? 'Talking' : 'Voice';
        el('span', '', row, String(p.ping));
        for (const v of [p.kills, p.assists, p.deaths]) el('span', '', row, String(v | 0));
        if (!m.ffa) el('span', 'rev', row, String(p.revives | 0));
      }
    });
  }
}
