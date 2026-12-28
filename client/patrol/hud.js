// The console. Down the left, one of four things to do: send the units (Dispatch), set things off (Direct), turn the city's dials (City), look into the
// cells (Jail). Down the right, the calls and the map. A right click on anything is all that can be done to it. What dispatch has in front of it on Patrol: the city's map with everybody on it, the units along the foot with who is in them and how they are, the
// calls down the side, what has been going on, a card for a car that has been clicked - and, through a body cam, what is said and what a body
// cam writes over its picture.
import { el, button } from '../ui/dom.js';
import { ORDER, HUES, CAR, CAR_NAME, PAINT, UNITS, DEED, DIAL, CODES, ACTS, makeOf } from '../../shared/patrol/patrol.js';
import { faceOf, portrait } from './folk.js';
import { placeName } from '../../shared/patrol/roads.js';
import { roadNet } from '../../shared/patrol/city.js';
import './patrol.css';

const MOOD = { Steady: '#9fd0ff', 'Good mood': '#7fe39a', 'Short-tempered': '#ff8f5a', 'On edge': '#ffcf4a', 'Worn out': '#a9b0bd', Shaken: '#ff6d7d', Down: '#ff4d4d' };
const ICON = { drunk: 'D', stolen: 'S', robbery: '!', argument: 'A', crash: 'C' };
const MPH = 2.23694;
const clock = (s) => {
  // (a shift is twelve hours of theirs: five in the afternoon till five in the morning)
  const m = Math.floor(17 * 60 + s * 1) % 1440;
  return [Math.floor(m / 60), m % 60, Math.floor((s * 60) % 60)].map((n) => String(n).padStart(2, '0'));
};
// what may be set off: [deed, name, what it does, where: 'street' | 'car' | 'unit']
const DEEDS = [
  ['Gangs', [[DEED.MUG, 'Street robbery', 'Ski masks out of a car, somebody loses their wallet'], [DEED.CREW, 'Armed crew', 'A car full of them, and they will not stop']], 'street'],
  ['On a street', [[DEED.ROBBERY, 'Shop robbery', 'A shop is held up, a car waits outside'], [DEED.ARGUMENT, 'Street fight', 'Two people, one parking spot'], [DEED.CRASH, 'Crash', 'Two cars, both drivers out']], 'street'],
  ['To a driver', [[DEED.SHOOT, 'Opens fire', 'Armed, and will not be taken'], [DEED.GUN, 'Has a gun', 'What they do with it is up to them'], [DEED.RUN, 'Will run', 'Does not stop for the lights'], [DEED.SPEED, 'Speeds', 'Foot down, red lights too'], [DEED.DRUNK, 'Drives drunk', 'All over the lane'], [DEED.STOLEN, 'Stole the car', 'The plate comes back hot']], 'car'],
  ['To an officer', [[DEED.CALM, 'Calm down', 'Patient, kinder'], [DEED.TEMPER, 'Lose patience', 'Short, quick to anger'], [DEED.REST, 'Second wind', 'Rested, less shaken']], 'unit'],
];
// what whoever is taken over can do: [act, name, 'foot' | 'car' | '', key]
const DOES = [[ACTS.DOOR, 'Get in or out', '', 'E'], [ACTS.SHOUT, 'Shout at the police', '', '1'], [ACTS.PUNCH, 'Punch', 'foot', '2'], [ACTS.DANCE, 'Dance', 'foot', '3'], [ACTS.HORN, 'Horn', 'car', '2'], [ACTS.BURN, 'Burnout', 'car', '3'], [ACTS.GUN, 'Gun', '', '4'], [ACTS.HANDS, 'Give up', '', '5']];
export const doesKey = (k, car) => DOES.find((d) => d[3] === k && (!d[2] || (d[2] === 'car') === car))?.[0];
const DIALS = [
  [DIAL.PACE, 'Speed', ['Paused', 'Half', 'Normal', 'Double', 'Four times']], [DIAL.CRIME, 'Crime', ['Quiet', 'Low', 'Normal', 'High', 'Out of hand']], [DIAL.GUNS, 'Guns about', ['None', 'Few', 'Normal', 'Many', 'Everywhere']],
  [DIAL.TRAFFIC, 'Traffic', ['Empty', 'Light', 'Normal', 'Busy', 'Rush hour']], [DIAL.TEMPER, 'Police temper', ['Saints', 'Patient', 'As they are', 'Short', 'Boiling']], [DIAL.HOUR, 'Hour', ['Day', 'Evening', 'As it goes', 'Night', 'Dead of night']],
];
const FONT = 'Oswald, "Arial Narrow", Arial, sans-serif';

export class PatrolHud {
  constructor(parent, patrol) {
    this.c = patrol;
    this.root = el('div', 'ptl', parent);
    this.cv = el('canvas', 'ptl-cv', this.root);
    this.g = this.cv.getContext('2d');
    // ---- along the top: whose night it is, what time, how fast it goes, how it stands
    const top = el('div', 'ptl-top', this.root), who = el('div', 'ptl-name', top);
    el('b', '', who, 'Port Alder PD');
    this.shiftT = el('span', '', who);
    const mid = el('div', 'ptl-when', top);
    this.time = el('b', 'ptl-time', mid);
    this.pace = el('div', 'ptl-pace', mid);
    this.paces = ['Pause', '½×', '1×', '2×', '4×'].map((n, k) => {
      const b = button('', this.pace, n);
      b.title = `${DIALS[0][2][k]}${k === 0 ? ' (P)' : ''}`;
      b.addEventListener('click', () => patrol.dial(DIAL.PACE, k));
      return b;
    });
    const bar = (name) => {
      const b = el('div', 'ptl-bar', this.bars);
      el('span', '', b, name);
      const i = el('i', '', el('div', '', b)), n = el('em', '', b);
      return { b, i, n };
    };
    this.bars = el('div', 'ptl-bars', top);
    this.trust = bar('Public trust');
    this.safe = bar('City safety');
    const menu = button('ptl-menu', top, 'Menu');
    menu.addEventListener('click', () => patrol.g.ui.showPause(true));

    // ---- down the left
    const left = el('div', 'ptl-left', this.root), tabs = el('div', 'ptl-tabs', left);
    this.panes = {};
    this.tabs = {};
    for (const [id, name] of [['dispatch', 'Dispatch'], ['direct', 'Direct'], ['city', 'City'], ['jail', 'Jail']]) {
      const b = (this.tabs[id] = button('', tabs, name));
      b.addEventListener('click', () => this.tab(id));
      this.panes[id] = el('div', `ptl-pane ptl-${id}`, left);
    }
    this.jailN = el('i', '', this.tabs.jail);
    this.dispatchPane(this.panes.dispatch);
    this.directPane(this.panes.direct);
    this.cityPane(this.panes.city);
    this.jailPane(this.panes.jail);

    // ---- down the right
    const right = el('div', 'ptl-right', this.root);
    el('h4', '', right, 'Calls');
    this.calls = el('div', 'ptl-calls', right);
    this.none = el('p', 'ptl-none', right, 'Nothing waiting');
    this.feed = el('div', 'ptl-feed', right);
    // ---- a car looked at; the papers that are being run
    this.look = el('div', 'ptl-car', this.root);
    const lt = el('div', 'ptl-car-t', this.look);
    this.lookT = el('b', '', lt);
    this.lookP = el('span', 'ptl-plate', lt);
    this.lookS = el('span', '', this.look);
    this.lookW = el('span', '', this.look);
    this.lookK = el('span', 'ptl-known', this.look);
    const lb = el('div', 'ptl-acts', this.look), one = (key, name, go) => this.act(lb, key, name, go);
    one('T', 'Pull over', () => patrol.key('KeyT'));
    this.lookC = one('C', 'Run the plate', () => patrol.key('KeyC'));
    one('', 'More', (e) => this.menu(e.clientX, e.clientY, { car: patrol.byId.get(patrol.car) }));
    this.papers = el('div', 'ptl-papers', this.root);
    this.got = [];
    this.hint = el('div', 'ptl-arm', this.root);
    this.hint.hidden = true;
    this.pop = el('div', 'ptl-pop', this.root);
    this.pop.hidden = true;

    // ---- the body cam's own writing
    this.cam = el('div', 'ptl-cam', this.root);
    const tl = el('div', 'ptl-cam-l', this.cam);
    this.camRec = el('b', '', tl);
    this.camWho = el('span', '', tl);
    this.camAt = el('span', '', tl);
    const tr = el('div', 'ptl-cam-r', this.cam);
    this.camT = el('b', '', tr);
    this.camId = el('span', '', tr);
    const mood = el('div', 'ptl-cam-m', this.cam);
    this.camMood = el('b', '', mood);
    this.camHeart = el('canvas', '', mood);
    this.camHeart.width = 220;
    this.camHeart.height = 44;
    this.camBpm = el('span', '', mood);
    const foot = el('div', 'ptl-foot', this.cam);
    this.act(foot, 'Space', 'Back to the city', () => patrol.watch(-1));
    this.mini = Array.from({ length: UNITS }, (_, k) => {
      const b = button('ptl-mini', foot, String(k + 1));
      b.style.setProperty('--u1', HUES[k]);
      b.addEventListener('click', () => patrol.watch(k));
      return b;
    });
    this.act(foot, 'B', 'Send backup', () => patrol.send(ORDER.BACKUP));
    this.act(foot, 'F', 'Break off', () => patrol.send(ORDER.FREE));
    this.act(foot, 'N', 'Voices', () => patrol.key('KeyN'));
    // ---- somebody taken over: who, how they stand with the police, what they can do
    this.me = el('div', 'ptl-me', this.root);
    const mt = el('div', 'ptl-me-t', this.me);
    this.meN = el('b', '', mt);
    this.meS = el('span', '', mt);
    this.meA = el('div', 'ptl-me-a', this.me);
    this.meB = DOES.map(([id, name, where, key]) => {
      const b = this.act(this.meA, key, name, () => patrol.act(id));
      return { id, where, b, t: b.lastChild };
    });
    this.act(this.meA, 'Esc', 'Let go', () => patrol.take(null));
    el('p', '', this.me, 'WASD to move, Shift to run, Space to brake, F or left click to shoot');
    this.me.hidden = true;
    this.cctv = el('div', 'ptl-cctv', this.root);
    this.cctvT = el('b', '', this.cctv);
    this.cctv.hidden = true;
    this.subs = el('div', 'ptl-subs', this.root);
    this.toast = el('div', 'ptl-note', this.root);
    this.sum = el('div', 'ptl-sum', this.root);
    this.sum.hidden = this.look.hidden = this.cam.hidden = true;
    this.lines = [];
    this.tab('dispatch');

    const cv = this.cv;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      const shut = !this.pop.hidden;
      this.shut();
      if (e.button === 2) {
        if (patrol.arm) return patrol.disarm();
        if (patrol.above) this.menu(e.clientX, e.clientY, patrol.what(e.clientX, e.clientY));
        return;
      }
      if (e.button || shut) return;
      if (patrol.mine) return void (patrol.trigger = true);
      this.drag = { x: e.clientX, y: e.clientY, x1: e.clientX, y1: e.clientY };
      cv.setPointerCapture?.(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      this.at = [e.clientX, e.clientY];
      if (this.drag) (this.drag.x1 = e.clientX), (this.drag.y1 = e.clientY);
      patrol.edge = document.fullscreenElement ? [e.clientX < 3 ? -1 : e.clientX > innerWidth - 3 ? 1 : 0, e.clientY < 3 ? 1 : e.clientY > innerHeight - 3 ? -1 : 0] : null;
    });
    addEventListener('pointerup', () => (patrol.trigger = false));
    cv.addEventListener('pointerup', (e) => {
      const d = this.drag;
      this.drag = null;
      if (!d || e.button) return;
      const x0 = Math.min(d.x, d.x1), x1 = Math.max(d.x, d.x1), y0 = Math.min(d.y, d.y1), y1 = Math.max(d.y, d.y1);
      if (!patrol.arm && (x1 - x0 > 9 || y1 - y0 > 9)) {
        let m = 0;
        for (const c of patrol.cars) {
          const q = c.unit >= 0 && patrol.put(c.x, c.y + 0.7, c.z);
          if (q && q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1) m |= 1 << c.unit;
        }
        if (m || !e.shiftKey) patrol.pick(e.shiftKey ? patrol.picked | m : m);
        return;
      }
      const t = performance.now(), twice = t - (this.clickT || 0) < 330;
      this.clickT = t;
      patrol.click(e.clientX, e.clientY, e.shiftKey, twice);
    });
    cv.addEventListener('wheel', (e) => (e.preventDefault(), patrol.wheel(e.deltaY)), { passive: false });
  }
  act(at, key, name, go) {
    const b = button('ptl-act', at);
    if (key) el('i', 'kbd', b, key);
    el('span', '', b, name);
    b.addEventListener('click', go);
    return b;
  }
  tab(id) {
    this.tabOn = id;
    for (const k in this.panes) (this.panes[k].hidden = k !== id), this.tabs[k].classList.toggle('on', k === id);
    if (id !== 'jail' && this.c.jail) this.c.peek(false);
    if (id !== 'direct') this.c.disarm();
  }
  // ---- Dispatch: the units, and what may be asked of whoever is picked
  dispatchPane(at) {
    this.cards = Array.from({ length: UNITS }, (_, k) => {
      const row = el('div', 'ptl-unit', at), b = button('ptl-unit-b', row), patrol = this.c;
      row.style.setProperty('--u1', HUES[k]);
      el('i', 'n', b, String(k + 1));
      const t = el('span', 'ptl-unit-t', b), name = el('b', '', t), mood = el('em', '', t), say = el('span', 'ptl-say', b), eye = button('ptl-eye', row, 'Eyes');
      b.addEventListener('click', (e) => (e.detail > 1 ? patrol.watch(k) : (patrol.pick(1 << k, e.shiftKey), patrol.center(k))));
      row.addEventListener('contextmenu', (e) => (e.preventDefault(), this.menu(e.clientX, e.clientY, { unit: k })));
      eye.addEventListener('click', () => patrol.watch(k));
      return { b: row, name, mood, say, eye };
    });
    const acts = el('div', 'ptl-acts', at), p = this.c;
    this.act(acts, 'B', 'Backup', () => p.send(ORDER.BACKUP)).title = 'Send the nearest free unit to help whoever is picked';
    this.act(acts, 'F', 'Break off', () => p.send(ORDER.FREE)).title = 'Leave it, back on patrol';
    this.autoB = this.act(acts, 'G', 'Think for themselves', () => p.send(ORDER.AUTO));
    this.help = el('p', 'ptl-help', at, 'Right click a street, a car or an officer for everything you can do there.');
  }
  // ---- Direct: a thing to set off, then where
  directPane(at) {
    this.deeds = [];
    for (const [title, l, where] of DEEDS) {
      el('h5', '', at, title);
      const g = el('div', 'ptl-deeds', at);
      for (const [id, name, say] of l) {
        const b = button('', g, name);
        b.title = say;
        b.addEventListener('click', () => this.c.armed({ id, name, say, where }));
        this.deeds.push([id, b]);
      }
    }
    el('h5', '', at, 'Anywhere');
    const g = el('div', 'ptl-deeds', at);
    const bank = button('', g, 'Rob the bank');
    bank.title = 'Three or four in ski masks at Alder Savings, Main St';
    bank.addEventListener('click', () => (this.c.give(DEED.BANK), this.c.toBank()));
    this.wantB = button('', g, 'A wanted person returns');
    this.wantB.title = 'Somebody who got away, or somebody new, drives into the city';
    this.wantB.addEventListener('click', () => this.c.give(DEED.WANTED));
    el('p', 'ptl-help', at, 'You start it. What they do next is up to them.');
  }
  cityPane(at) {
    this.dialB = DIALS.map(([id, name, l]) => {
      const row = el('div', 'ptl-dial', at), t = el('div', '', row), s = el('div', 'steps', row);
      el('b', '', t, name);
      const say = el('span', '', t);
      return { id, l, say, b: l.map((n, k) => {
        const b = button('', s);
        b.title = n;
        b.setAttribute('aria-label', `${name}: ${n}`);
        b.addEventListener('click', () => this.c.dial(id, k));
        return b;
      }) };
    });
  }
  jailPane(at) {
    const acts = el('div', 'ptl-acts', at);
    this.peekB = this.act(acts, 'J', 'Look into the cells', () => this.c.peek());
    this.inmates = el('div', 'ptl-inmates', at);
    this.jailNone = el('p', 'ptl-help', at, 'Nobody in the cells. Whoever is arrested is booked here; whoever was shot comes from the hospital first.');
  }
  jailList(S) {
    const l = S.jail || [], key = l.map((q) => q.id).join() + this.c.cell + S.ward;
    this.jailN.textContent = l.length ? String(l.length) : '';
    this.jailNone.hidden = l.length > 0;
    if (key !== this.jailKey) {
      this.jailKey = key;
      this.inmates.textContent = '';
      this.bails = l.sort((a, b) => a.c - b.c).map((q) => {
        const r = el('div', `ptl-inmate ${this.c.jail && this.c.cell === q.c ? 'on' : ''}`, this.inmates), b = button('', r), im = el('img', '', b), t = el('span', '', b);
        im.alt = '';
        portrait(this.c.g.renderer.renderer, faceOf(1, q.l, q.f)).then((u) => (im.src = u));
        el('b', '', t, q.n);
        el('span', '', t, q.w);
        const s = el('em', '', t);
        b.addEventListener('click', () => this.c.peek(true, q.c));
        const a = el('div', '', r);
        button('', a, 'Release').addEventListener('click', () => this.c.g.conn.action(48, ORDER.JAIL, 0, q.id, 0, 0));
        button('', a, 'To county').addEventListener('click', () => this.c.g.conn.action(48, ORDER.JAIL, 1, q.id, 0, 0));
        return { id: q.id, s };
      });
      if (S.ward) el('p', 'ptl-help', this.inmates, `${S.ward} at St. Brigid under guard`);
    }
    for (const b of this.bails || []) {
      const q = l.find((k) => k.id === b.id), t = q && `Cell ${q.c + 1}${q.h ? ', bandaged' : ''} · ${q.b < 900 && q.w ? `out in ${Math.floor(q.b / 60)}:${String(q.b % 60).padStart(2, '0')}` : ''}`;
      if (q && b.s.textContent !== t) b.s.textContent = t;
    }
  }
  // ---------------------------------------------------------------- all that can be done to what was right clicked
  menu(x, y, q) {
    const c = this.c, S = c.state, l = [];
    if (!S) return;
    const on = [0, 1, 2, 3, 4, 5].filter((k) => c.picked & (1 << k)), us = on.length === 1 ? `Unit ${on[0] + 1}` : on.length ? `${on.length} units` : '';
    let title = '';
    if (q.unit !== undefined) {
      const U = S.units[q.unit];
      title = U.n;
      l.push(['See through their eyes', () => c.watch(q.unit)], ['Send backup', () => c.send(ORDER.BACKUP, 1 << q.unit)], ['Break off', () => c.send(ORDER.FREE, 1 << q.unit)], [U.a ? 'Take orders only' : 'Think for themselves', () => c.send(ORDER.AUTO, 1 << q.unit)], null);
      for (const [id, name] of DEEDS[3][1]) l.push([name, () => c.give(id, q.unit), 'd']);
    } else if (q.person) {
      const P = q.person;
      title = P.name || 'Somebody';
      l.push(['Take over', () => c.take(P)], null);
      if (P.id) for (const [id, name] of DOES.filter((d) => d[2] !== 'car' && d[0] !== ACTS.DOOR)) l.push([name, () => c.act(id, P.id), 'd']);
    } else if (q.car) {
      const k = q.car;
      c.car = k.id;
      title = `${PAINT[k.tint][0]} ${CAR_NAME[k.type]}, ${k.plate}`;
      l.push(['Take over the driver', () => c.take({ car: k.id })], null);
      l.push([`${us || 'Nearest unit'}: pull it over`, () => c.stopCar(k)], ['Run the plate', () => c.send(ORDER.CHECK, 0, k.id)], null);
      for (const [id, name] of DEEDS[2][1]) l.push([`Driver: ${name.toLowerCase()}`, () => c.give(id, k.id), 'd']);
    } else if (q.call) {
      title = q.call.title;
      l.push([`Send ${us || 'the nearest unit'}`, () => c.send(ORDER.CALL, c.picked || c.nearest(q.call), q.call.id)]);
    } else {
      const at = q.at;
      title = placeName(roadNet(), at.x, at.z);
      if (us) l.push([`Send ${us} here`, () => c.sendTo(at)]);
      l.push(['Look here', () => c.goTo(at.x, at.z)], null);
      for (const [id, name] of [...DEEDS[0][1], ...DEEDS[1][1], [DEED.DRUNK, 'Drunk driver'], [DEED.STOLEN, 'Stolen car']]) l.push([`${name} here`, () => c.give(id, 0, at), 'd']);
    }
    this.pop.textContent = '';
    el('h6', '', this.pop, title);
    for (const o of l) {
      if (!o) {
        el('hr', '', this.pop);
        continue;
      }
      const b = button(o[2] || '', this.pop, o[0]);
      b.addEventListener('click', () => (this.shut(), o[1]()));
    }
    this.pop.hidden = false;
    const r = this.pop.getBoundingClientRect(), R = this.root.getBoundingClientRect();
    this.pop.style.left = `${Math.min(x, R.right - r.width - 8) - R.left}px`;
    this.pop.style.top = `${Math.min(y, R.bottom - r.height - 8) - R.top}px`;
  }
  shut() {
    this.pop.hidden = true;
  }
  // ---------------------------------------------------------------- papers: a licence handed over, what Records has on it; a plate
  paper(m) {
    const key = m.k === 'id' ? `i${m.id}` : `p${m.car}`, was = this.got.find((q) => q.key === key), now = performance.now();
    if (was) was.e.remove(), this.got.splice(this.got.indexOf(was), 1);
    const e = el('div', `ptl-paper ${m.k}`, null), row = (n, v, c) => (el('dt', '', l, n), el('dd', c || '', l, v));
    let l;
    if (m.k === 'id') {
      const h = el('header', '', e);
      el('b', '', h, 'ALDER STATE');
      el('span', '', h, 'DRIVER LICENSE');
      const b = el('div', 'front', e), im = el('img', '', b);
      im.alt = '';
      portrait(this.c.g.renderer.renderer, faceOf(1, m.look, m.f)).then((u) => (im.src = u));
      l = el('dl', '', b);
      row('DL', m.no, 'no'), row('EXP', m.exp), row('LN', m.n.split(' ')[1].toUpperCase()), row('FN', m.n.split(' ')[0].toUpperCase()), row('ADD', m.addr.toUpperCase()), row('DOB', m.born), row('SEX', `${m.sex}   HGT ${m.tall}   EYES ${m.eyes}`);
      const f = el('footer', '', e);
      if (!m.done) el('span', 'wait', f, 'Handed over. Not run yet');
      else {
        const say = { VALID: 'VALID', EXPIRED: 'EXPIRED', SUSPENDED: 'SUSPENDED', NONE: 'NO LICENSE ON FILE' }[m.status];
        el('b', m.status === 'VALID' ? 'ok' : 'bad', f, say);
        el('b', m.want ? 'bad' : 'ok', f, m.want ? `WANTED: ${m.want.toUpperCase()}` : 'NO WARRANTS');
        el('span', '', f, `${m.points} ${m.points === 1 ? 'point' : 'points'}`);
      }
    } else {
      const h = el('header', '', e);
      el('b', '', h, 'REGISTRATION');
      el('span', 'ptl-plate', h, m.plate);
      l = el('dl', '', e);
      row('Vehicle', `${PAINT[m.tint][0]} ${makeOf({ type: m.type, id: m.car })}`), row('Owner', m.stolen ? `${m.owner}, reported it stolen` : m.owner + (m.same ? ', the driver' : ', not the driver'), m.stolen ? 'bad' : ''), row('Expires', m.exp, m.bad ? 'bad' : ''), row('Insurance', m.insured ? 'On file' : 'None', m.insured ? '' : 'bad');
      if (m.stolen) el('footer', '', e).append(Object.assign(document.createElement('b'), { className: 'bad', textContent: 'STOLEN VEHICLE' }));
    }
    this.got.push({ key, m, e, at: now });
    while (this.got.length > 12) this.got.shift().e.remove();
    this.gotKey = '';
  }
  // (only what belongs to the unit that is watched or picked, or to the car that is looked at)
  papersNow(S) {
    const c = this.c, now = performance.now(), k = c.cam ? c.cam - 1 : c.picked && !(c.picked & (c.picked - 1)) ? Math.log2(c.picked) : -1, U = S.units[k];
    const l = this.got.filter((q) => now - q.at < (q.m.done || q.m.k !== 'id' ? 32000 : 45000) && (q.m.k === 'id' ? q.m.u === k : U?.q === q.m.car || c.car === q.m.car)).slice(-3), key = l.map((q) => q.key + q.at).join();
    if (key === this.gotKey) return;
    this.gotKey = key;
    this.papers.replaceChildren(...l.map((q) => q.e));
  }
  show(on) {
    this.root.hidden = !on;
    document.body.classList.toggle('patrolling', on);
    if (!on) document.body.classList.remove('patrol-cam', 'patrol-jail');
  }
  clear() {
    this.feed.textContent = this.subs.textContent = this.papers.textContent = '';
    this.lines.length = this.got.length = 0;
    this.gotKey = '';
  }
  note(t) {
    this.toast.textContent = t;
    this.toast.classList.remove('on');
    void this.toast.offsetWidth;
    this.toast.classList.add('on');
  }

  // ---------------------------------------------------------------- what is said and done
  say(m) {
    if (m.log) {
      const d = el('p', m.k || 'plain', null, m.text);
      if (m.x !== undefined) (d.tabIndex = -1), d.addEventListener('click', () => (this.c.watch(-1), this.c.goTo(m.x, m.z)));
      this.feed.prepend(d);
      while (this.feed.children.length > 6) this.feed.lastChild.remove();
      return;
    }
    this.lines.push({ ...m, at: performance.now(), dur: 1500 + m.text.length * 62 });
    if (this.lines.length > 30) this.lines.shift();
  }
  // the words under the picture: of whoever is near the unit that is watched, or selected, and its radio
  words() {
    const c = this.c, now = performance.now(), k = c.cam ? c.cam - 1 : c.picked && !(c.picked & (c.picked - 1)) ? Math.log2(c.picked) : -1;
    const l = this.lines.filter((m) => now - m.at < m.dur && (m.u === k || (m.u === -1 && (c.cam || k >= 0)) || (!m.r && (c.mine ? c.byMe(m.id) : k >= 0 && c.near(m.id, k))))).slice(-(c.cam ? 3 : 2)), key = l.map((m) => m.at).join() + c.cam;
    if (key === this.subKey) return;
    this.subKey = key;
    this.subs.textContent = '';
    for (const m of l) {
      const p = el('p', m.r ? 'radio' : m.o ? 'cop' : 'them', this.subs);
      el('b', '', p, m.r ? `${m.n} · radio` : m.n);
      el('span', '', p, m.text);
      const say = m.r && CODES.filter(([r]) => r.test(m.text)).map((q) => q[1]);
      if (say?.length) el('small', '', p, say.slice(0, 2).join(' · '));
    }
  }

  // ---------------------------------------------------------------- each frame
  draw(dt) {
    const c = this.c, S = c.state, cam = !!c.cam;
    if (!S) return;
    document.body.classList.toggle('patrol-jail', !!c.jail);
    document.body.classList.toggle('patrol-me', !!c.mine);
    this.me.hidden = !c.mine;
    if (c.mine) this.whoIAm(S, c.mine);
    this.cctv.hidden = !c.jail;
    if (this.wasCam !== cam) {
      this.wasCam = cam;
      document.body.classList.toggle('patrol-cam', cam);
      this.cam.hidden = !cam;
      this.subKey = '';
    }
    const T = S.t + (720 - S.t - S.left > 0 ? 0 : 0), [hh, mm] = clock(T), set = (e, t) => e.textContent !== t && (e.textContent = t);
    set(this.time, `${hh}:${mm}`);
    for (const [b, n] of [[this.trust, S.trust], [this.safe, S.safe]]) {
      if (b.v === n) continue;
      if (b.v !== undefined) (b.b.className = 'ptl-bar'), void b.b.offsetWidth, (b.b.className = `ptl-bar ${n > b.v ? 'up' : 'down'}`);
      b.v = n;
      b.i.style.width = `${n}%`;
      b.i.style.background = n > 65 ? '#6fd08a' : n > 40 ? '#ffc247' : '#f0533f';
      set(b.n, String(n));
    }
    set(this.shiftT, `Shift ${S.shift}`);
    if (c.jail) set(this.cctvT, `● REC  CCTV ${c.cell >= 0 ? `CELL ${c.cell + 1}` : 'CELL BLOCK'}   ${hh}:${mm}`);
    this.jailList(S);
    this.papersNow(S);
    this.dialsNow(S);
    this.arming();
    this.units(S);
    this.callList(S);
    this.words();
    this.sums(S);
    cam ? this.lens(S, dt) : c.jail || c.mine ? this.wipe() : this.marks(S);
  }
  whoIAm(S, m) {
    const key = `${m.p}|${m.c}|${m.g}|${m.am}|${m.hp}|${m.h}|${m.w}|${m.hu}`;
    if (key === this.meKey) return;
    this.meKey = key;
    this.meN.textContent = m.n;
    const cops = m.w.length, car = !!m.c;
    this.meS.textContent = m.hu ? 'The police are after you. Pull over, or do not' : cops ? 'An officer is dealing with you' : car ? 'At the wheel' : 'On foot';
    this.meS.className = m.hu || cops ? 'hot' : '';
    for (const q of this.meB) {
      q.b.hidden = !!q.where && (q.where === 'car') !== car;
      q.t.textContent = q.id === ACTS.DOOR ? (car ? 'Get out' : 'Take a car') : q.id === ACTS.GUN ? (m.g ? `Put the gun away (${m.am})` : 'Pull a gun') : q.id === ACTS.HANDS ? (m.h ? 'Hands down' : 'Hands up') : DOES.find((d) => d[0] === q.id)[1];
    }
  }
  wipe() {
    this.look.hidden = true;
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.clearRect(0, 0, this.cv.width, this.cv.height);
  }
  dialsNow(S) {
    const key = (S.dials || []).join();
    if (key === this.dialKey) return;
    this.dialKey = key;
    for (const d of this.dialB) {
      const v = S.dials[d.id];
      d.say.textContent = d.l[v];
      d.b.forEach((b, k) => (b.classList.toggle('on', k <= v), b.setAttribute('aria-pressed', String(k === v))));
    }
    this.paces.forEach((b, k) => b.classList.toggle('on', k === S.dials[DIAL.PACE]));
    this.root.classList.toggle('paused', !S.dials[DIAL.PACE]);
  }
  arming() {
    const a = this.c.arm, key = a ? a.id : -1;
    if (key === this.armKey) return;
    this.armKey = key;
    this.hint.hidden = !a;
    for (const [id, b] of this.deeds) b.classList.toggle('on', id === key);
    if (a) (this.hint.textContent = ''), el('b', '', this.hint, a.name), el('span', '', this.hint, `Click ${{ street: 'a street', car: 'a car', unit: 'an officer' }[a.where]}. Right click to put it away`);
  }
  units(S) {
    S.units.forEach((u, k) => {
      const C = this.cards[k], on = !!(this.c.picked & (1 << k)), key = `${u.n}|${u.s}|${u.m}|${u.a}|${on}|${u.sc}|${this.c.cam}|${u.hp > 0}`;
      if (C.key === key) return;
      C.key = key;
      const hot = /SHOTS|DOWN|pursuit/i.test(u.s);
      C.b.classList.toggle('on', on);
      C.b.classList.toggle('hot', hot);
      C.b.classList.toggle('scene', !!u.sc);
      C.name.textContent = u.n.split(' ')[1];
      C.say.textContent = u.s + (u.a ? '' : ' · orders only');
      C.mood.textContent = u.m;
      C.mood.style.color = MOOD[u.m] || '#9aa';
      C.eye.textContent = u.sc ? 'Live' : 'Eyes';
      C.b.title = `${u.n}, ${u.y} ${u.y === 1 ? 'year' : 'years'} on the job. Tonight: ${u.st.stops} stops, ${u.st.warnings} warnings, ${u.st.tickets} tickets, ${u.st.arrests} arrests`;
      const m = this.mini[k];
      m.classList.toggle('on', this.c.cam === k + 1);
      m.classList.toggle('hot', hot);
      m.classList.toggle('scene', !!u.sc);
      m.title = `${u.n}: ${u.s}`;
    });
  }
  callList(S) {
    const key = S.calls.map((k) => `${k.id}:${k.units}:${k.place}`).join('|');
    this.none.hidden = S.calls.length > 0;
    if (key !== this.callKey) {
      this.callKey = key;
      this.calls.textContent = '';
      this.ages = S.calls.map((k) => {
        const b = button(`ptl-call ${k.units.length ? 'sent' : ''} ${k.kind}`, this.calls), t = el('span', 'ptl-call-t', b);
        el('b', '', t, k.title);
        const age = el('em', '', t);
        el('span', '', b, k.place);
        el('small', '', b, k.text);
        const f = el('span', 'ptl-call-f', b, k.units.length ? '' : 'Click to send somebody');
        for (const n of k.units) (el('i', '', f, String(n + 1)).style.background = HUES[n]);
        b.addEventListener('click', () => (this.c.watch(-1), this.c.goTo(k.x, k.z), this.c.send(ORDER.CALL, this.c.picked || this.c.nearest(k), k.id)));
        return { id: k.id, age };
      });
    }
    for (const a of this.ages || []) {
      const k = S.calls.find((q) => q.id === a.id);
      if (k) a.age.textContent = `${Math.floor(k.age / 60)}:${String(k.age % 60).padStart(2, '0')}`;
    }
  }
  sums(S) {
    const s = S.sum;
    if (!s) return void (this.sum.hidden || (this.sum.hidden = true));
    if (this.sum.hidden) {
      this.sum.hidden = false;
      this.sum.textContent = '';
      el('small', '', this.sum, `Shift ${S.shift} is over`);
      el('b', 'grade', this.sum, s.grade);
      const l = el('dl', '', this.sum);
      for (const [n, v] of [['Public trust', s.trust], ['City safety', s.safe], ['Calls', s.calls], ['Stops', s.stops], ['Warnings', s.warnings], ['Tickets', s.tickets], ['Arrests', s.arrests], ['Pursuits', s.chases], ['Shootings', s.shootings], ['Lives saved', s.saved], ['Officers lost', s.fallen]]) el('dt', '', l, n), el('dd', '', l, String(v));
      el('span', '', this.sum, `Officer of the night: ${s.best}`);
      this.sumT = el('em', '', this.sum);
      el('i', 'ptl-made', this.sum, 'Car models: Aeroux, amogusstrikesback2 (CC BY 4.0) · Ddiaz Design (CC BY-NC-SA 4.0) · temich, AxiØm (CC BY-NC 4.0) · ActsOfDoge, geyges. From Sketchfab, simplified. Things: streetpharmacy, Sousinho, Alexander Kurmanin, ButterBrain (CC BY 4.0). People: Microsoft Rocketbox (MIT)');
    }
    this.sumT.textContent = `The next shift begins in ${Math.max(0, Math.ceil(s.t))}`;
  }
  // over the city: who is who
  marks(S) {
    const c = this.c, g = this.g, dpr = Math.min(1.5, devicePixelRatio || 1), W = innerWidth, H = innerHeight, u = Math.max(0.8, H / 1000), now = c.g.time;
    this.size(dpr, W, H);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    // (somebody on foot, under the pointer)
    if (this.at && !this.drag && !c.arm) {
      const w = c.personAt(...this.at), q = w && c.put(w.x, c.g.world.arena.level + 2.15, w.z);
      if (q) (g.fillStyle = '#ffb02e'), g.beginPath(), g.moveTo(q[0], q[1] + 7 * u), g.lineTo(q[0] - 7 * u, q[1] - 5 * u), g.lineTo(q[0] + 7 * u, q[1] - 5 * u), g.closePath(), g.fill(), (g.font = `600 ${14 * u}px ${FONT}`), this.word(w.name || 'Right click to take over', q[0], q[1] - 16 * u, '#fff');
    }
    const Y = c.g.world.arena.level, box = (x, y, w, h, r, fill, line) => {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fillStyle = fill;
      g.fill();
      if (line) (g.strokeStyle = line), (g.lineWidth = 2 * u), g.stroke();
    };
    // the calls
    for (const k of S.calls) {
      const q = c.put(k.x, Y + 7, k.z), b = c.put(k.x, Y + 0.5, k.z);
      if (!q) continue;
      const col = k.units.length ? '#ffb02e' : '#f04232', p = 1 + 0.12 * Math.sin(now * 6);
      if (b) (g.strokeStyle = col), (g.lineWidth = 2 * u), g.beginPath(), g.moveTo(...b), g.lineTo(q[0], q[1] + 14 * u), g.stroke();
      g.beginPath();
      g.arc(q[0], q[1], 15 * u * p, 0, 7);
      g.fillStyle = col;
      g.fill();
      g.fillStyle = '#fff';
      g.font = `700 ${17 * u}px ${FONT}`;
      g.fillText(ICON[k.kind] || '!', q[0], q[1] + u);
      g.font = `600 ${14 * u}px ${FONT}`;
      this.word(k.title, q[0], q[1] - 25 * u, '#fff');
    }
    // the car looked at, and what one hovers over
    const aim = c.arm, over = this.at && !this.drag && (!aim || aim.where !== 'street') ? c.carAt(...this.at, aim ? 34 : 22) : null, sel = c.byId.get(c.car);
    this.cv.style.cursor = aim ? 'crosshair' : over ? 'pointer' : 'default';
    if (aim && this.at) {
      const [x, y] = aim.where === 'street' ? this.at : over && (over.unit >= 0) === (aim.where === 'unit') ? c.put(over.x, over.y + 0.7, over.z) || this.at : this.at;
      (g.strokeStyle = '#ffb02e'), (g.lineWidth = 2.5 * u), g.beginPath(), g.arc(x, y, (22 + 2 * Math.sin(now * 7)) * u, 0, 7), g.stroke();
    }
    for (const q of new Set([over, sel])) {
      if (!q || q.unit >= 0) continue;
      const p = c.put(q.x, q.y + 0.7, q.z);
      if (!p) continue;
      const s = (q === sel ? 19 : 16) * u;
      g.strokeStyle = q === sel ? '#fff' : 'rgba(255,255,255,0.7)';
      g.lineWidth = 2 * u;
      g.beginPath();
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.moveTo(p[0] + i * s, p[1] + j * s * 0.5), g.lineTo(p[0] + i * s, p[1] + j * s), g.lineTo(p[0] + i * s * 0.5, p[1] + j * s);
      g.stroke();
      if (q !== sel) {
        const l = this.limit(q);
        g.font = `600 ${14 * u}px ${FONT}`;
        this.word(`${Math.round(q.v * MPH)} mph in a ${l}`, p[0], p[1] - 27 * u, q.v * MPH > l * 1.22 ? '#ffb02e' : '#fff');
      }
    }
    // who is being stopped
    for (const q of c.cars) if (q.hunted && q.unit < 0 && q !== sel) {
      const p = c.put(q.x, q.y + 0.7, q.z);
      if (p) (g.strokeStyle = 'rgba(255,90,70,0.9)'), (g.lineWidth = 2 * u), g.beginPath(), g.arc(p[0], p[1], 15 * u, 0, 7), g.stroke();
    }
    // the units
    for (const q of c.cars) {
      if (q.unit < 0) continue;
      const p = c.put(q.x, q.y + 2.6, q.z), U = S.units[q.unit], on = c.picked & (1 << q.unit);
      if (!p) continue;
      const s = 13 * u;
      if (on) {
        const f = c.put(q.x, q.y + 0.1, q.z);
        if (f) (g.strokeStyle = HUES[q.unit]), (g.lineWidth = 2.5 * u), g.beginPath(), g.ellipse(f[0], f[1], 21 * u, 13 * u, 0, 0, 7), g.stroke();
      }
      box(p[0] - s, p[1] - s * 2.3, s * 2, s * 1.75, 4 * u, on ? HUES[q.unit] : 'rgba(9,12,17,0.86)', HUES[q.unit]);
      g.fillStyle = on ? '#0b0e13' : HUES[q.unit];
      g.font = `700 ${17 * u}px ${FONT}`;
      g.fillText(String(q.unit + 1), p[0], p[1] - s * 1.38);
      if (U && (on || U.sc)) (g.font = `600 ${13.5 * u}px ${FONT}`), this.word(U.s, p[0], p[1] - s * 3, /SHOTS|DOWN/.test(U.s) ? '#ff6b57' : '#fff');
    }
    // the officers who are out of their cars
    for (const U of S.units) {
      const p = c.view?.people.list.get(U.p);
      if (!p?.on || p.car) continue;
      const q = c.put(p.x, p.y + 2, p.z);
      if (q) (g.fillStyle = HUES[U.k]), g.beginPath(), g.moveTo(q[0], q[1] + 5 * u), g.lineTo(q[0] - 5 * u, q[1] - 4 * u), g.lineTo(q[0] + 5 * u, q[1] - 4 * u), g.closePath(), g.fill();
    }
    for (const p of c.pings) {
      const w = p.car ? c.byId.get(p.car) : p, k = (now - p.t) / 1.2, q = w && c.put(w.x, (w.y ?? Y) + 0.2, w.z);
      if (q) (g.globalAlpha = 1 - k), (g.strokeStyle = p.hot ? '#ff6a3c' : '#fff'), (g.lineWidth = 3 * u), g.beginPath(), g.ellipse(q[0], q[1], (8 + k * 34) * u, (5 + k * 21) * u, 0, 0, 7), g.stroke(), (g.globalAlpha = 1);
    }
    if (this.drag && Math.hypot(this.drag.x1 - this.drag.x, this.drag.y1 - this.drag.y) > 9) {
      const d = this.drag;
      (g.strokeStyle = 'rgba(255,255,255,0.85)'), (g.fillStyle = 'rgba(255,255,255,0.08)'), (g.lineWidth = 1.5);
      g.fillRect(d.x, d.y, d.x1 - d.x, d.y1 - d.y);
      g.strokeRect(d.x, d.y, d.x1 - d.x, d.y1 - d.y);
    }
    // the card of the car
    this.look.hidden = !sel || sel.unit >= 0 || !sel.on;
    if (!this.look.hidden) {
      const k = c.known?.get(sel.id), l = this.limit(sel), t = (e, s) => e.textContent !== s && (e.textContent = s);
      t(this.lookT, `${PAINT[sel.tint][0]} ${makeOf(sel)}`);
      const D = c.view.people.list, inn = [...D.values()].filter((p) => p.on && p.car === sel.id && p.unit < 0).length;
      t(this.lookW, inn > 1 ? `${inn} people in it` : inn ? 'Driver alone' : 'Moving');
      t(this.lookP, sel.plate);
      t(this.lookS, `${Math.round(sel.v * MPH)} mph in a ${l} · ${placeName(roadNet(), sel.x, sel.z)}`);
      t(this.lookK, k ? `${k.owner} · ${k.flag}` : 'Plate not run');
      this.lookK.className = `ptl-known ${k ? (k.bad ? 'bad' : 'ok') : ''}`;
      this.lookC.disabled = !!k;
    }
  }
  limit(q) {
    const N = roadNet();
    let best = 30, bd = 1e9;
    if (q.limT > performance.now()) return q.lim;
    const l = N.lanes;
    for (const L of l) {
      if (L.link || (L.hw ? q.y < this.c.g.world.arena.level + 5 : q.y > this.c.g.world.arena.level + 6.5 && !L.ramp)) continue;
      for (let i = 1; i < L.at.length; i++) {
        const ax = L.p[i * 3 - 3], az = L.p[i * 3 - 1], ex = L.p[i * 3] - ax, ez = L.p[i * 3 + 2] - az, t = Math.max(0, Math.min(1, ((q.x - ax) * ex + (q.z - az) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(ax + ex * t - q.x, az + ez * t - q.z);
        if (d < bd) (bd = d), (best = L.limit);
      }
    }
    q.limT = performance.now() + 700;
    return (q.lim = best);
  }
  size(dpr, W, H) {
    if (this.cv.width !== Math.round(W * dpr) || this.cv.height !== Math.round(H * dpr)) (this.cv.width = Math.round(W * dpr)), (this.cv.height = Math.round(H * dpr));
  }
  // what the camera on a chest writes over its picture
  lens(S, dt) {
    const c = this.c, U = S.units[c.cam - 1], g = this.g, set = (e, t) => e.textContent !== t && (e.textContent = t);
    this.look.hidden = true;
    if (!this.blank) (this.blank = true), g.setTransform(1, 0, 0, 1, 0, 0), g.clearRect(0, 0, this.cv.width, this.cv.height);
    this.blank = false;
    this.cv.style.cursor = 'default';
    if (!U) return;
    const p = c.view.people.list.get(U.p), inCar = !!p?.car || !p?.on, s = c.g.time, [hh, mm] = clock(S.t), sec = String(Math.floor((performance.now() / 1000) % 60)).padStart(2, '0');
    set(this.camRec, `Ofc. ${U.n}`);
    set(this.camWho, `Unit ${c.cam}${inCar ? ', in the car' : ''}`);
    void s;
    set(this.camAt, U.s);
    set(this.camT, `${hh}:${mm}:${sec}`);
    set(this.camId, `PORT ALDER PD · SHIFT ${S.shift} · UNIT ${c.cam}`);
    set(this.camMood, U.m);
    this.camMood.style.color = MOOD[U.m] || '#fff';
    // the heart: what the mood is a word for
    const hot = /SHOTS|DOWN/.test(U.s) ? 78 : /pursuit|foot|High-risk/i.test(U.s) ? 52 : U.sc ? 14 : 0, want = 66 + hot + ({ Shaken: 26, 'On edge': 18, 'Short-tempered': 10 }[U.m] || 0);
    this.bpm = (this.bpm || 70) + (want - (this.bpm || 70)) * Math.min(1, dt * 0.7);
    this.beat = ((this.beat || 0) + (dt * this.bpm) / 60) % 1;
    set(this.camBpm, U.hp > 0 ? `${Math.round(this.bpm + 2 * Math.sin(s * 0.7))} bpm` : 'NO SIGNAL');
    const h = this.camHeart, q = h.getContext('2d'), w = h.width, H = h.height, b = this.beat, spike = U.hp <= 0 ? 0 : b < 0.05 ? -b * 90 : b < 0.1 ? -4.5 + (b - 0.05) * 620 : b < 0.16 ? 26 - (b - 0.1) * 640 : b < 0.2 ? -12 + (b - 0.16) * 300 : b > 0.36 && b < 0.5 ? Math.sin(((b - 0.36) / 0.14) * Math.PI) * 5 : 0;
    const step = Math.max(1, Math.round(dt * 70));
    q.globalCompositeOperation = 'copy';
    q.drawImage(h, -step, 0);
    q.globalCompositeOperation = 'source-over';
    q.clearRect(w - step, 0, step, H);
    q.strokeStyle = MOOD[U.m] || '#fff';
    q.lineWidth = 2;
    q.beginPath();
    q.moveTo(w - step - 1, this.lastY ?? H * 0.62);
    q.lineTo(w - 1, (this.lastY = H * 0.66 - spike));
    q.stroke();
  }
  word(t, x, y, c) {
    const g = this.g;
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(8,11,15,0.88)';
    g.strokeText(t, x, y);
    g.fillStyle = c;
    g.fillText(t, x, y);
  }
}
void CAR;
