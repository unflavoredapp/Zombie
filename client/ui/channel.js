// The foot of the room list: the channel - what people in the lobby write - and beside it who is there (server/http/channel.js)
import { el, button } from './dom.js';
import { post } from '../net/api.js';
import { playerId } from '../net/identity.js';

export class Channel {
  // who(): { name, level } as we go by
  constructor(parent, who) {
    this.who = who;
    this.since = 0;
    const root = el('div', 'ch', parent), chat = el('section', 'ch-chat', root), here = el('section', 'ch-here', root);
    el('h3', '', chat, 'Channel');
    this.log = el('div', 'ch-log', chat);
    this.log.setAttribute('role', 'log');
    const form = el('form', 'ch-form', chat);
    this.input = el('input', '', form);
    this.input.type = 'text';
    this.input.maxLength = 120;
    this.input.autocomplete = 'off';
    this.input.placeholder = 'Say something to the lobby';
    this.input.setAttribute('aria-label', 'Say something to the lobby');
    const send = button('ch-send', form, 'Send');
    send.type = 'submit';
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const say = this.input.value.trim();
      if (!say) return;
      this.input.value = '';
      this.ask(say).catch((err) => (this.input.value ||= say, this.line('', err.message)));
    });
    this.hereT = el('h3', '', here, 'In the lobby');
    this.list = el('div', 'ch-list', here);
  }
  line(name, text) {
    const p = el('p', name ? '' : 'sys', this.log);
    if (name) el('b', '', p, `${name} » `);
    p.append(text);
    while (this.log.childElementCount > 80) this.log.firstChild.remove();
    this.log.scrollTop = this.log.scrollHeight;
  }
  async ask(say) {
    const { name, level } = this.who();
    const a = await post('/api/channel', { name, level, guestId: playerId(), since: this.since, say });
    for (const l of a.lines) if (l.n !== this.since) (this.since = l.n), this.line(l.name, l.text);
    const key = JSON.stringify(a.here);
    if (key === this.key) return;
    this.key = key;
    this.hereT.textContent = `In the lobby · ${a.here.length}`;
    this.list.textContent = '';
    for (const p of a.here) {
      const r = el('div', '', this.list);
      el('span', '', r, `Lv.${p.level}`);
      el('b', '', r, p.name);
    }
  }
  run(on) {
    clearInterval(this.iv);
    this.iv = 0;
    if (!on) return;
    const go = () => this.ask().catch(() => {});
    go();
    this.iv = setInterval(go, 3000);
  }
}
