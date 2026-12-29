// Search and Destroy on the screen: who is still up on each side under the score, what the bomb is doing, the round's beginning and its end, what
// the key would do and how far our hands are with it, and whose eyes we look out of once we are down.
import { el } from './dom.js';
import { TEAMS } from '../../shared/deathmatch.js';
import { SND, PH, BOMB, DOING, BY_TEXT } from '../../shared/bomb.js';
import './ux-bomb.css';

const WHAT = { [DOING.ARM]: ['arm the bomb', 'Arming the bomb'], [DOING.CUT]: ['cut the wires', 'Cutting the wires'] };

export class BombHud {
  constructor(parent) {
    this.root = el('div', 'snd', parent);
    this.root.hidden = true;
    this.pips = [0, 1].map((k) => el('div', `snd-pips p${k}`, this.root));
    this.state = el('div', 'snd-state', this.root);
    this.big = el('div', 'snd-big', this.root);
    this.bigK = el('span', '', this.big);
    this.bigT = el('b', '', this.big);
    this.bigS = el('em', '', this.big);
    this.ask = el('div', 'snd-ask', this.root);
    this.askT = el('span', '', this.ask);
    this.bar = el('i', '', el('div', 'snd-bar', this.ask));
    this.eyes = el('div', 'snd-eyes', this.root);
    this.key = '';
  }
  /** d: { b: the server's telling, side: ours, up: [alive, of] of ours and theirs, could, doing, done, me, carrier, eyes: { name, color, n } or null, bind, score, left } */
  update(d) {
    const on = !!d;
    if (this.root.hidden === on) this.root.hidden = !on;
    if (!on) return void (this.key = '');
    const { b, side, up } = d, atk = side === b.atk;
    if (this.bar && d.doing) this.bar.style.width = `${Math.round(d.done * 100)}%`;
    const prep = b.phase === PH.PREP, s = Math.ceil(d.left);
    const key = [b.phase, b.round, b.is, b.site, b.by, b.won, b.how, side, up, d.could, d.doing, d.eyes?.name, d.eyes?.hint, prep && s, d.score, d.other, d.look].join();
    if (key === this.key) return;
    this.key = key;
    up.forEach(([n, of], k) => {
      const p = this.pips[k];
      p.style.setProperty('--team', TEAMS[k ? 1 - side : side].color);
      p.innerHTML = Array.from({ length: of }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('');
    });
    const site = b.site < 2 ? 'AB'[b.site] : '';
    const carry = b.by === d.me ? 'You have the bomb' : d.carrier ? `${d.carrier} has the bomb` : '';
    this.state.textContent = d.look ? (d.look === 1 ? 'Look at the map: that is where they are' : 'They have just seen where you all are') : b.phase === PH.END ? '' : b.is === BOMB.SET ? `Bomb armed at ${site}` : atk ? (b.is === BOMB.DOWN ? 'The bomb is down: pick it up' : carry) : 'Defend A and B';
    this.state.className = `snd-state${d.look === 1 ? ' mine' : d.look ? ' hot' : b.is === BOMB.SET ? ' hot' : b.by === d.me && atk ? ' mine' : ''}`;
    // the middle of the screen: before a round, and after it
    this.big.hidden = !prep && b.phase !== PH.END;
    if (prep) {
      const last = Math.max(...d.score) === SND.WIN - 1;
      this.big.className = 'snd-big';
      this.bigK.textContent = `Round ${b.round + 1}${last ? ' · match point' : ''}${b.round && b.round % SND.SWAP === 0 ? ' · sides swapped' : ''}`;
      this.bigT.textContent = atk ? 'Attack' : 'Defend';
      this.bigS.textContent = `${atk ? 'Arm the bomb at A or B, or take them all down' : 'Keep them off A and B. If it is armed, cut it'} · ${s}`;
      if (b.behind < 2) el('i', '', this.bigS, b.behind === side ? `${d.score[1 - side] - d.score[side]} rounds behind: ${SND.LOOK} seconds in, your map shows where they all are` : `They are ${d.score[side] - d.score[1 - side]} rounds behind: ${SND.LOOK} seconds in, they see where you all are. Keep moving`);
      this.big.style.setProperty('--team', TEAMS[side].color);
    } else if (b.phase === PH.END) {
      const won = b.won === side;
      this.big.className = `snd-big ${won ? 'won' : 'lost'}`;
      this.bigK.textContent = `${d.score[side]} : ${d.score[1 - side]}`;
      this.bigT.textContent = won ? 'Round won' : 'Round lost';
      this.bigS.textContent = b.how === 0 ? (won ? BY_TEXT[0] : 'Your side is down') : BY_TEXT[b.how];
    }
    const w = WHAT[d.doing || d.could];
    this.ask.hidden = !w && !d.other;
    this.ask.classList.toggle('busy', !!d.doing);
    if (w) this.askT.innerHTML = d.doing ? w[1] : `Hold <span class="kbd">${d.bind}</span> to ${w[0]}`;
    else if (d.other) this.askT.textContent = d.other;
    this.eyes.hidden = !d.eyes;
    if (d.eyes) {
      this.eyes.textContent = '';
      el('span', '', this.eyes, 'Watching');
      el('b', '', this.eyes, d.eyes.name).style.color = d.eyes.color;
      if (d.eyes.hint) el('em', '', this.eyes, d.eyes.hint);
    }
  }
}
