// The bots' voices, played (server/botvoice.js says who and which clip): a pack a voice (scripts/voice/make.py), fetched the first time that voice is
// heard and cut up as it is needed. Heard as anybody on the microphone is: on the voice chat's own volume, their microphone lit while they speak.
import { VOX } from '../../shared/voxindex.js';

const GAIN = 0.85;

export class BotVoices {
  constructor(game) {
    this.g = game;
    this.packs = new Map(); // voice -> Promise of its bytes
    this.now = new Map(); // id -> when they are done (ms)
    this.said = new Map(); // `voice:clip` -> its sound, the last few
  }
  pack(v) {
    if (!this.packs.has(v)) this.packs.set(v, fetch(`/voice/${v}.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`voice ${v}: ${r.status}`)))));
    return this.packs.get(v);
  }
  async play(id, v, clip) {
    const g = this.g, a = g.audio, at = VOX[v]?.[clip];
    if (!at || !a.ready || g.settings?.botVoices === false) return;
    try {
      const key = `${v}:${clip}`;
      let b = this.said.get(key);
      if (!b) {
        const all = await this.pack(v);
        b = await a.ctx.decodeAudioData(all.slice(at[0], at[0] + at[1]));
        this.said.set(key, b);
        if (this.said.size > 24) this.said.delete(this.said.keys().next().value);
      }
      const src = a.ctx.createBufferSource(), gain = a.ctx.createGain();
      src.buffer = b;
      gain.gain.value = GAIN;
      src.connect(gain).connect(a._voiceIn);
      src.start();
      this.now.set(id, performance.now() + b.duration * 1000);
    } catch (err) {
      this.packs.delete(v);
      console.warn('[voice]', err.message);
    }
  }
  // whoever of them is speaking
  talking() {
    const t = performance.now();
    for (const [id, till] of this.now) if (till < t) this.now.delete(id);
    return [...this.now.keys()];
  }
}
