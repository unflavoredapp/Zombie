// The Esc menu's list of who is in the match, to report somebody from (server/tagged.js): beside the menu, not over it. A row each; a press on one
// opens what for. An admin has a switch on every row as well: the ankle monitor on or off.
import { el, button } from './dom.js';
import { glyphLeg } from './monitoricon.js';
import './ux-reports.css';

const WHY = [['cheating', 'Cheating'], ['abuse', 'Abusive chat'], ['griefing', 'Ruining the match']];

export class Reports {
  // say(command): sent as chat
  constructor(parent, say) {
    this.say = say;
    this.root = el('div', 'rpt', parent);
    this.root.hidden = true;
    el('b', 'rpt-t', this.root, 'Report a player');
    el('p', 'rpt-p', this.root, 'Three different players’ reports put an ankle monitor on somebody for three days. They can still play, but everybody sees where they are.');
    this.list = el('div', 'rpt-list', this.root);
    this.sent = new Set();
    this.open = 0;
    this.root.addEventListener('click', (e) => e.stopPropagation());
  }
  // people: [{ id, name, tag }], without oneself
  show(on, people = [], admin = false) {
    this.root.hidden = !on;
    this.open = 0;
    this.people = people;
    this.admin = admin;
    if (on) this.draw();
  }
  draw() {
    this.list.textContent = '';
    for (const p of this.people) {
      const r = el('div', `rpt-row${this.open === p.id ? ' open' : ''}`, this.list), n = el('span', 'rpt-n', r);
      if (p.tag) el('i', '', n).innerHTML = glyphLeg;
      el('span', '', n, p.name);
      if (this.admin) {
        const b = button('rpt-b mon', r);
        b.textContent = p.tag ? 'Take monitor off' : 'Put monitor on';
        b.addEventListener('click', () => (this.say(`/monitor ${p.id} ${p.tag ? 'off' : 'on'}`), (p.tag = p.tag ? 0 : 72), this.draw()));
      }
      const b = button('rpt-b', r);
      b.disabled = !!p.tag || this.sent.has(p.name);
      b.textContent = p.tag ? 'Wears a monitor' : this.sent.has(p.name) ? 'Reported' : 'Report';
      b.addEventListener('click', () => ((this.open = this.open === p.id ? 0 : p.id), this.draw()));
      if (this.open !== p.id) continue;
      const w = el('div', 'rpt-why', r);
      for (const [k, t] of WHY) {
        const c = button('rpt-b', w);
        c.textContent = t;
        c.addEventListener('click', () => (this.say(`/report ${p.id} ${k}`), this.sent.add(p.name), (this.open = 0), this.draw()));
      }
    }
  }
}
