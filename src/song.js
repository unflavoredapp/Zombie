const STEPS = 16;

export function emptySong() {
  return {
    title: "Night Block",
    bpm: 142,
    hook: "On the block, one life",
    kick: Array.from({ length: STEPS }, (_, i) => i % 4 === 0),
    snare: Array.from({ length: STEPS }, (_, i) => i % 8 === 4),
    hat: Array.from({ length: STEPS }, () => true),
  };
}

export function playSong(song) {
  const ctx = new AudioContext();
  const step = 60 / song.bpm / 2;
  const now = ctx.currentTime + 0.05;
  for (let i = 0; i < STEPS; i++) {
    const t = now + i * step;
    if (song.kick[i]) tone(ctx, t, 52, 0.18, "sine", 0.9);
    if (song.snare[i]) noise(ctx, t, 0.12, 0.35);
    if (song.hat[i]) noise(ctx, t, 0.04, 0.12);
  }
  return ctx;
}

function tone(ctx, time, freq, dur, type, gain) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  osc.frequency.exponentialRampToValueAtTime(28, time + dur);
  amp.gain.setValueAtTime(gain, time);
  amp.gain.exponentialRampToValueAtTime(0.001, time + dur);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(time);
  osc.stop(time + dur);
}

function noise(ctx, time, dur, gain) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  const amp = ctx.createGain();
  src.buffer = buffer;
  amp.gain.setValueAtTime(gain, time);
  amp.gain.exponentialRampToValueAtTime(0.001, time + dur);
  src.connect(amp);
  amp.connect(ctx.destination);
  src.start(time);
}
