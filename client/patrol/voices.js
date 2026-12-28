// What is said on Patrol, aloud: the browser's own voices, one to a person for as long as they are about, higher or lower, quicker or slower. A radio's is
// thinner and has a click at either end. Off with N, and kept off.
export class Voices {
  constructor(audio) {
    this.audio = audio;
    this.on = true;
    try {
      this.on = localStorage.getItem('patrol.voices') !== '0';
    } catch {}
    this.of = new Map();
    this.list = [];
    const load = () => (this.list = (speechSynthesis.getVoices?.() || []).filter((v) => /^en/i.test(v.lang)));
    if (typeof speechSynthesis !== 'undefined') load(), speechSynthesis.addEventListener?.('voiceschanged', load);
  }
  toggle() {
    this.on = !this.on;
    if (!this.on) this.hush();
    try {
      localStorage.setItem('patrol.voices', this.on ? '1' : '0');
    } catch {}
    return this.on;
  }
  hush() {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }
  // m: { id, n, f, o, r, d, text }, loud: 0..1; tone: how they are ('edge' ...)
  say(m, loud, mood = '') {
    if (!this.on || loud < 0.05 || typeof SpeechSynthesisUtterance === 'undefined' || !this.list.length) return;
    const key = m.d ? 'desk' : `${m.o}${m.n}`;
    let v = this.of.get(key);
    if (!v) {
      let h = 0;
      for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      const she = /female|zira|samantha|jenny|aria|susan|hazel|karen|moira|tessa|catherine|linda|heera|sonia|libby/i, he = /\bmale|david|mark|guy|george|daniel|james|ryan|richard|alex|fred|ravi|thomas|christopher|eric|roger|steffan/i;
      const l = this.list.filter((x) => (m.f ? she : he).test(x.name)), pool = l.length ? l : this.list;
      v = { voice: pool[h % pool.length], pitch: (m.f ? 1.08 : 0.86) + ((h >> 5) % 30) / 100 - 0.15, rate: 0.98 + ((h >> 9) % 22) / 100 };
      this.of.set(key, v);
    }
    // (never far behind what is on the screen)
    if (speechSynthesis.pending) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(m.text.replace(/\.\.\.+/g, ', '));
    u.voice = v.voice;
    const e = /edge|Shaken/.test(mood) ? 1.14 : /Worn/.test(mood) ? 0.88 : 1;
    u.rate = Math.min(1.6, v.rate * e * (m.text.includes('!') ? 1.14 : 1) * (m.r ? 1.08 : 1));
    u.pitch = Math.max(0.1, Math.min(2, v.pitch * (m.text.includes('!') ? 1.12 : 1)));
    u.volume = Math.min(1, loud * (m.text.includes('!') ? 1 : 0.85));
    speechSynthesis.speak(u);
  }
  // the radio's click, the sirens: made here, of nothing
  ctx() {
    return this.audio?._ctx || null;
  }
  horn(d) {
    const c = this.ctx();
    if (!c || d > 120) return;
    const g = c.createGain(), v = 0.16 / (1 + d / 14);
    g.gain.setValueAtTime(0, c.currentTime);
    g.gain.linearRampToValueAtTime(v, c.currentTime + 0.02);
    g.gain.setValueAtTime(v, c.currentTime + 0.5);
    g.gain.linearRampToValueAtTime(0, c.currentTime + 0.56);
    g.connect(c.destination);
    for (const f of [392, 494]) {
      const o = c.createOscillator();
      (o.type = 'sawtooth'), (o.frequency.value = f), o.connect(g), o.start(), o.stop(c.currentTime + 0.6);
    }
  }
  click(loud = 0.4) {
    const c = this.ctx();
    if (!c || !this.on) return;
    const n = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 0.07, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) * 0.5;
    n.buffer = b;
    const f = c.createBiquadFilter(), g = c.createGain();
    (f.type = 'bandpass'), (f.frequency.value = 1900), (f.Q.value = 1.4), (g.gain.value = loud * 0.35);
    n.connect(f).connect(g).connect(this.audio._master || c.destination);
    n.start();
  }
  // l: [{ d: m away }] of the cars with their siren going, nearest first
  sirens(l, dt) {
    const c = this.ctx();
    if (!c) return;
    this.wail ||= [0, 1].map((k) => {
      const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
      (o.type = 'sawtooth'), (f.type = 'lowpass'), (f.frequency.value = 1500), (g.gain.value = 0);
      o.connect(f).connect(g).connect(this.audio._master || c.destination);
      o.start();
      return { o, g, f, t: k * 1.7 };
    });
    this.wail.forEach((w, k) => {
      const s = l[k];
      w.t += dt;
      const vol = s ? 0.05 / (1 + s.d / 22) * (s.d > 330 ? 0 : 1) : 0;
      w.g.gain.setTargetAtTime(vol, c.currentTime, 0.12);
      w.o.frequency.setTargetAtTime(760 + 380 * Math.sin((w.t % 60) * 1.35 + k), c.currentTime, 0.03);
      w.f.frequency.setTargetAtTime(s ? Math.max(500, 2200 - s.d * 6) : 500, c.currentTime, 0.1);
    });
  }
  dispose() {
    this.hush();
    for (const w of this.wail || []) w.o.stop(), w.g.disconnect();
    this.wail = null;
  }
}
