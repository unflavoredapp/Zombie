// The deathmatch's part of the screen (server/deathmatch.js): the two scores and the clock at the top, the class to come back as
// while we are dead, and who won. The campaign's own panels are out of the way meanwhile (ux-match.css, body.in-match).
import { signArt } from './flags.js';
import { Deploy } from './deploy.js';
import { setName, el, svgEl } from './dom.js';
import { glyph } from './icons.js';
import { realGun } from './realpic.js';
import { TDM, TEAMS } from '../../shared/deathmatch.js';
import { SND } from '../../shared/bomb.js';
import { DEM } from '../../shared/demolition.js';
import { TAGS } from '../../shared/dogtags.js';
import { num } from './format.js';
import { GUNS, SIDEARMS, CAMOS, PERKS, ROUNDS, allowed, pvpInfo, rankName, opensAt, dinarFor } from '../../shared/pvp.js';
import { challenges } from '../net/pvpkit.js';
import { playerCard } from './playercard.js';
import { glyphLeg } from './monitoricon.js';
import { roundIcon } from './roundicon.js';
import { loadedIn } from '../../shared/rounds.js';
import { ITEM_DEFS, WEAPONS } from '../../shared/defs.js';
import { rankIcon } from './ranks.js';

import './ux-match.css';
import './ux-arcade.css';
import { KillPop } from './killpop.js';
import { LOCK } from '../../shared/lockdown.js';
import { killMark } from './killmark.js';
import './ux-killpop.css';

export const LEFT = 1; // (the side of the bar the Salvors are on)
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
    this.round = el('div', 'match-round', bar);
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
      const cols = ['Ping', 'Kills', 'Assists', 'Deaths', 'Flags'].map((t) => el('span', t === 'Flags' ? 'flg' : '', top, t));
      return { h, flag, name, flags: cols[4], rows: el('div', 'match-rows', h) };
    });
    this.dead = el('div', 'match-dead', this.root);
    this.by = el('div', 'match-by', this.dead);
    this.kcCard = el('div', 'match-kc-card', this.dead);
    this.deadT = el('div', 'match-dead-t', this.dead);
    // the kill cam and the replays at a match's end: what it is and whose eyes, their crosshair, and how to be done with it. The kill cam as a
    // recorder shows it (rec): a bar that runs with it, a frame, how long there is of it left, us in the picture; who, what with and how at its foot
    this.kc = el('div', 'match-kc', this.root);
    el('i', 'kc-lines', this.kc);
    this.kcT = el('b', 'kc-t', this.kc);
    this.kcN = el('span', 'kc-n', this.kc);
    this.kcBar = el('i', '', el('div', 'kc-bar', this.kc));
    this.kcFell = el('em', '', this.kcBar.parentNode); // (where on it one falls)
    const frame = el('div', 'kc-frame', this.kc);
    for (const k of ['a', 'b', 'c', 'd']) el('i', k, frame);
    el('span', 'kc-rec', frame, 'Replay');
    this.kcLeft = el('span', 'kc-left', frame, '');
    this.kcVic = el('span', 'kc-vic', frame, '');
    this.kcYou = el('span', 'kc-you', this.kc);
    el('b', '', this.kcYou, 'You');
    this.kcHp = el('i', '', el('u', '', this.kcYou));
    this.kcGun = el('div', 'kc-gun', this.kc);
    this.kcHow = el('div', 'kc-how', this.kc); // (how far, how many hits, to the head, what was loaded)
    this.kcWho = el('div', 'match-kc-card kc-who', this.kc);
    this.kcXh = el('div', 'kc-xh', this.kc); // (where they aim, as they had it)
    for (const k of ['t', 'b', 'l', 'r']) el('i', k, this.kcXh);
    this.kcS = el('div', 'kc-keys', this.kc);
    this.kc.hidden = true;
    this.kit = el('div', 'match-kit');
    const row = el('div', 'match-classes', this.kit);
    this.cards = GUNS.map((c, k) => {
      const d = el('div', 'match-class', row);
      el('span', 'kbd', d, String(k + 1));
      realGun(el('i', 'match-ico', d), c.gun);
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
  update(m, { me, alive, left, dead, best, killer, players, board, xp, kit, cam = false, replay = null, again = false, deploy = null, talking = null , home = 0, tape = null, eyes = false, hot = null, tagged = null, round = 0 }) {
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
    if (m.lock) this.lock = m.lock; // (what the match itself says comes anew, without it)
    const L = m.isle && this.lock, solo = m.ffa || m.isle; // (Lockdown, on the same bar: the squads left, the gas, the money)
    const score = m.ffa ? [players.get(me)?.kills | 0, rival?.kills | 0] : m.score;
    const goal = m.tags ? TAGS.GOAL : m.demo ? DEM.WIN : m.bomb ? SND.WIN : m.ffa ? TDM.FFA_KILLS : TDM.KILLS;
    const { level } = pvpInfo(xp);
    const has = allowed(kit, level, challenges());
    const side = m.teams.get(me)?.team ?? 0, mine = solo ? 0 : side;
    const t = L ? clock(L.time) : clock(Math.max(0, Math.ceil(left)));
    this._board(m, me, mine, players, (board || m.over) && !replay && !(m.over && this.waitFor()), talking); // (every frame: it has a key of its own)
    const back = Math.max(0, Math.ceil(TDM.RESPAWN - dead));
    if (!m.over) this.overT = performance.now();
    if (tape) this.kcXh.hidden = tape.aim || tape.away;
    this._tape(cam && !replay ? tape : null);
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
    // (who did it is said for a moment, and then it goes: what is seen from then on is out of somebody's eyes)
    const told = eyes || (m.isle && dead > 3);
    const key = [L && [L.squads, L.cash, L.phase, L.hot].join('|'), round, told, again, !!deploy, replay?.stage, replay?.id, m.over && this.waitFor(), home, score, rival?.name, m.over, m.won, t, alive, back, has.gun, has.side, has.camo, has.perk, has.round, has.att, cam, killer?.m, xp, mine, best?.name, best?.kills, tape?.hits?.n, killer?.name].join();
    if (key === this.key) return;
    this.key = key;
    // (each on its own side, whichever is ours: ours is the one that is lit. A free-for-all: ours on the left)
    this.round.textContent = round ? `Round ${String(round).padStart(2, '0')}` : '';
    (solo ? [mine, 1 - mine] : [LEFT, 1 - LEFT]).forEach((team, k) => {
      const S = this.sides[k];
      S.s.style.setProperty('--team', TEAMS[team].color);
      S.s.classList.toggle('ours', solo ? !k : team === mine);
      const label = L ? (k ? 'Cash' : 'Squads') : m.ffa ? (k ? (rival?.name || '') : 'You') : k ? TEAMS[team].name : `${TEAMS[team].name} · you`;
      setName(S.name, label);
      // (each under its own sign; in a free-for-all nobody has one)
      if (S.team !== (solo ? -1 : team)) (S.team = solo ? -1 : team), (S.flag.innerHTML = solo ? '' : signArt(team));
      S.n.textContent = L ? (k ? `$${L.cash.toLocaleString('en')}` : String(L.squads).padStart(2, '0')) : String(score[team]).padStart(3, '0');
      S.s.classList.toggle('money', !!L && !!k);
      S.fill.style.width = `${Math.min(100, (score[team] / goal) * 100)}%`;
    });
    this.root.classList.toggle('alone', !!solo);
    this.time.textContent = '';
    el('b', '', this.time, m.isle ? 'Lockdown' : m.tags ? 'Kill Confirmed' : m.demo ? 'Demolition' : m.bomb ? 'Search and Destroy' : m.ffa ? 'Free-for-all' : 'Team Deathmatch');
    el('em', '', this.time, L ? L.phase : `${goal} ${m.bomb ? 'wins' : m.tags ? 'tags' : 'kills'}`);
    el('span', '', this.time, t.padStart(5, '0'));
    this.time.classList.toggle('low', L ? L.hot : left < 30);
    this.dead.hidden = alive || m.over || !!deploy || told;
    this.kcS.textContent = '';
    for (const [k, t] of [again && ['R', 'Watch again'], ['Space', 'Skip']].filter(Boolean)) {
      const d = el('span', '', this.kcS);
      el('span', 'kbd', d, k);
      el('em', '', d, t);
    }
    // (a kill of ours is called out to us as it happens, never over a replay)
    this.pops.hidden = !alive || m.over || !!replay;
    this.by.hidden = !killer || cam;
    this.kc.hidden = !cam && !replay;
    const seen = replay || (cam && killer);
    this.kcT.textContent = !replay ? 'Kill cam' : replay.stage === 'final' ? 'Final kill' : 'MVP';
    const rec = cam && !replay;
    this.kc.classList.toggle('rec', !!rec);
    this.kcN.textContent = rec ? '' : seen?.name || '';
    this.kcN.style.color = seen?.color || '';
    if (rec && killer) this._how(killer, tape, players.get(me)?.name);
    this.dead.classList.toggle('cam', !!cam);
    document.body.classList.toggle('in-killcam', (!!cam && !m.over) || !!replay);
    this.kcCard.hidden = !killer || cam;
    if (killer) {
      this.by.textContent = '';
      el('span', '', this.by, 'Killed by');
      if (killer.gun) {
        realGun(el('i', 'match-ico', this.by), killer.gun, killer.look);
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
    const when = m.isle && L && (L.out || !L.reborn) ? '' : m.lives ? 'Out until the next round' : back > 0 ? `Back in ${back}` : 'Coming in';
    this.deadT.textContent = [when, !cam && again && 'R watch again'].filter(Boolean).join(' · ');
    this.cards.forEach((c, k) => {
      c.classList.toggle('on', k === has.gun);
      c.classList.toggle('locked', GUNS[k].level > level);
    });
    this.wears.textContent = [`${SIDEARMS[has.side].name} sidearm`, `${CAMOS[has.camo].name} camo`, `${ROUNDS[has.round].name} bullets`, PERKS[has.perk].name].join(' · ');
    this.end.hidden = !m.over || !!replay;
    if (m.over) {
      this.endT.textContent = m.won < 0 ? 'Draw' : m.won === (m.ffa ? me : side) ? 'Victory' : 'Defeat';
      this.endT.style.color = m.won < 0 ? '' : TEAMS[m.ffa ? (m.won === me ? 0 : 1) : m.isle ? (m.won === side ? 0 : 1) : m.won].color;
      this.endS.textContent = `${m.isle ? `${L?.place ? `Your squad came ${L.place}${['th', 'st', 'nd', 'rd'][L.place % 10 > 3 || (L.place > 10 && L.place < 14) ? 0 : L.place % 10]} of ${LOCK.SQUADS}` : 'Lockdown'}` : m.ffa ? `${rankName(level)} · level ${level}` : `${m.score[mine]} to ${m.score[1 - mine]}`}${best ? ` · most kills: ${best.mine ? 'you' : best.name}, ${best.kills}` : ''}${this.got ? ` · +${num(this.got)} XP · +${num(dinarFor(this.got))} Dinar` : ''} ${again ? ' · R watch the best play again' : ''} · ${home > 0 ? `main menu in ${home}` : 'next match in a moment'}${home > 0 ? ' · Enter to go now' : ''}`;
    }
  }

  // the foot of the kill cam: what with, whose card, and how
  _how(k, tape, me) {
    this.kcVic.textContent = `Victim: ${me || 'you'}`;
    this.kcGun.textContent = '';
    if (k.gun) {
      el('span', '', this.kcGun, `Killed with: ${ITEM_DEFS[k.gun]?.name || ''}`);
      realGun(el('i', 'match-ico', this.kcGun), k.gun, k.look);
    }
    playerCard(this.kcWho, k);
    this.kcHow.textContent = '';
    const tile = (cls, t, text, art = '') => {
      const d = el('div', cls, this.kcHow);
      if (art) el('i', '', d).innerHTML = art;
      else el('b', '', d, t);
      el('span', '', d, text);
    };
    const hits = tape?.hits?.n || 0, load = loadedIn(k, k.gun);
    if (k.m > 1) tile('', `${k.m} m`, 'Distance');
    if (hits) tile('', String(hits), hits === 1 ? 'Hit' : 'Hits');
    if (k.head) tile('head', '', 'Headshot', killMark('head').replace('viewBox="0 0 160 92"', 'viewBox="46 0 68 76"'));
    if (load && WEAPONS[k.gun] && !WEAPONS[k.gun].melee) tile('', '', ROUNDS[load].name, roundIcon(load));
  }
  // the tape: { left (s), done (0..1), fell (where on it), you: [x, y] in the picture as fractions, or null, hp }
  _tape(t) {
    if (!t) return;
    const s = Math.max(0, t.left);
    this.kcLeft.textContent = `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;
    this.kcBar.style.transform = `scaleX(${t.done.toFixed(4)})`;
    this.kcFell.style.left = `${(t.fell * 100).toFixed(2)}%`;
    if (t.hp !== this.hpWas) (this.hpWas = t.hp), (this.kcHp.style.width = `${Math.max(0, Math.min(100, t.hp))}%`), this.kcYou.classList.toggle('down', !t.hp);
    this.kcYou.hidden = !t.you;
    if (t.you) this.kcYou.style.transform = `translate(${(t.you[0] * 100).toFixed(2)}vw, ${(t.you[1] * 100).toFixed(2)}vh) translate(-50%, -100%)`;
  }

  // a moment of the result alone before the replays come (server/deathmatch.js HOLD), and no longer than that if none do
  waitFor() {
    return performance.now() - (this.overT || 0) < 2600;
  }

  // a kill of ours, and XP that came in (EVT.PAID): killpop.js
  kill(name, color, how) {
    this.pops.kill(name, color, how);
  }
  gain(n, why = 0) {
    this.got = (this.got || 0) + n;
    this.pops.gain(n, why);
  }
  // tags picked up (game/dogtags.js): the other side's, or one of our own
  took(good) {
    const e = (this.tookE ||= el('div', 'match-took', this.root));
    e.textContent = good ? 'Kill confirmed' : 'Kill denied';
    e.className = 'match-took';
    void e.offsetWidth;
    e.className = `match-took on${good ? '' : ' no'}`;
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
    this.board.className = `match-board${m.ffa || m.isle ? ' ffa' : ''}${m.over ? ' final' : ''}${m.tags ? ' flags' : ''}`;
    if (!on || !players) return void (this.bkey = '');
    const list = [];
    for (const [id, t] of m.teams) {
      const p = players.get(id);
      if (p) list.push({ id, team: m.ffa || m.isle ? 0 : t.team, squad: t.team, level: t.level, dashes: t.dashes, tag: !!t.tag, name: p.name, kills: p.kills | 0, deaths: t.deaths, assists: t.assists, revives: t.revives, takes: t.takes, talk: !!talking?.(id), ping: Math.round(p.ping || 0) });
    }
    if (m.isle) for (const p of list) p.near = p.squad === m.teams.get(me)?.team; // (one's own squad first)
    list.sort((a, b) => (b.near | 0) - (a.near | 0) || b.kills - a.kills || a.deaths - b.deaths || a.id - b.id);
    const key = JSON.stringify([list.map((p) => ({ ...p, ping: Math.round(p.ping / 10) })), m.score]);
    if (key === this.bkey) return;
    this.bkey = key;
    [this.bWhat.textContent, this.bGoal.textContent] = this.what?.() || ['', ''];
    [mine, 1 - mine].forEach((team, k) => {
      const H = this.halves[k];
      H.h.style.setProperty('--team', TEAMS[team].color);
      H.h.hidden = (m.ffa || m.isle) && k === 1;
      if (H.flag) H.flag.innerHTML = m.ffa || m.isle ? '' : signArt(team);
      H.flags.textContent = m.tags ? 'Tags' : 'Flags';
      H.name.textContent = m.isle ? 'Lockdown · your squad first' : m.ffa ? 'Free-for-all' : `${TEAMS[team].name} · ${m.score[team]}`;
      H.rows.textContent = '';
      for (const p of m.isle ? list.slice(0, 18) : list) if (p.team === team) {
        const row = el('div', 'match-row' + (p.id === me || p.near ? ' me' : ''), H.rows);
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
        el('span', 'flg', row, String(p.takes | 0));
      }
    });
  }
}
