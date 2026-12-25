export function createAudio(getSettings) {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let effectsGain = null;
  let musicNodes = [];
  let started = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      musicGain = ctx.createGain();
      effectsGain = ctx.createGain();
      musicGain.connect(master);
      effectsGain.connect(master);
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    applyVolumes();
    return ctx;
  }

  function applyVolumes() {
    if (!ctx) return;
    const s = getSettings();
    master.gain.value = s.master;
    musicGain.gain.value = s.music;
    effectsGain.gain.value = s.effects;
  }

  function envGain(duration, peak) {
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    g.connect(effectsGain);
    return g;
  }

  function tone(freq, duration, type, peak) {
    if (!ensure()) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(envGain(duration, peak));
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.02);
  }

  function noise(duration, peak, cutoff) {
    if (!ensure()) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    src.connect(filter);
    filter.connect(envGain(duration, peak));
    src.start();
  }

  function startMusic() {
    if (!ensure() || started) return;
    started = true;
    const drone = ctx.createOscillator();
    drone.type = "sine";
    drone.frequency.value = 55;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.08;
    drone.connect(droneGain);
    droneGain.connect(musicGain);
    drone.start();

    const fifth = ctx.createOscillator();
    fifth.type = "triangle";
    fifth.frequency.value = 82.5;
    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.025;
    fifth.connect(fifthGain);
    fifthGain.connect(musicGain);
    fifth.start();

    musicNodes = [drone, fifth];
  }

  function setNight(night) {
    if (!musicNodes[0]) return;
    musicNodes[0].frequency.setTargetAtTime(night ? 46 : 55, ctx.currentTime, 0.4);
  }

  return {
    unlock() {
      ensure();
      startMusic();
    },
    applyVolumes,
    setNight,
    shot() {
      noise(0.12, 0.5, 1800);
      tone(140, 0.08, "square", 0.08);
    },
    reload() {
      tone(420, 0.05, "square", 0.05);
      setTimeout(() => tone(280, 0.06, "square", 0.04), 180);
    },
    empty() {
      tone(180, 0.04, "square", 0.04);
    },
    hit() {
      noise(0.08, 0.25, 900);
    },
    hurt() {
      tone(90, 0.18, "sawtooth", 0.08);
    },
    pickup() {
      tone(520, 0.08, "triangle", 0.05);
      tone(740, 0.1, "triangle", 0.04);
    },
    board() {
      noise(0.1, 0.3, 600);
      tone(160, 0.08, "square", 0.04);
    },
    groan() {
      tone(70 + Math.random() * 30, 0.35, "sawtooth", 0.035);
    },
    step() {
      noise(0.05, 0.08, 400);
    },
    ui() {
      tone(340, 0.04, "triangle", 0.03);
    },
  };
}
