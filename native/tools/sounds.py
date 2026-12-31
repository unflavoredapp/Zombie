# Every sound of the game into one file (sounds.bin): the recordings of client/audio/samples (CC0: CREDITS.md there), cut into their takes, and the ones nobody
# recorded, made here out of noise and tones.
#   sounds.py <client/audio> <out>
#   'OGSN' u32 count, then { name, u32 rate, f32 gain, u32 samples, u32 takes, takes x { u32 from, n }, u32 bytes, four bits a step }
import re, struct, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, lfilter

src, out = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(7)
SR = 44100
js = open(f'{src}/samples.js').read()
REC = {}
for m in re.finditer(r'^\s*(\w+): \{([^}]*)\}', js, re.M):
    s = re.search(r'slices: \[([^\]]*)\]', m[2])
    REC[m[1]] = [float(x) for x in s[1].split(',')] if s else None

def decode(name, rate=SR):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{src}/samples/{name}.ogg', '-ac', '1', '-ar', str(rate), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)
def takes(name, rate=SR):
    a, s = decode(name, rate), REC.get(name)
    if not s: return [a]
    return [a[int(s[i] * rate):int((s[i] + s[i + 1]) * rate)].copy() for i in range(0, len(s), 2)]

# ---- tools
def t_(sec): return np.arange(int(sec * SR)) / SR
def noise(sec): return rng.standard_normal(int(sec * SR))
def band(x, lo, hi, n=2):
    if lo <= 0: return sosfilt(butter(n, min(hi, SR * 0.49), 'low', fs=SR, output='sos'), x)
    if hi >= SR / 2 * 0.98: return sosfilt(butter(n, lo, 'high', fs=SR, output='sos'), x)
    return sosfilt(butter(n, [lo, hi], 'band', fs=SR, output='sos'), x)
def dec(sec, tau, att=0.0004):
    t = t_(sec)
    return np.exp(-t / tau) * np.minimum(1, t / att)
def tone(sec, f0, f1=None, ph=0):
    t = t_(sec)
    f = f0 if f1 is None else f0 * (f1 / f0) ** (t / sec)
    return np.sin(2 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / SR + ph)
def pad(x, n):
    y = np.zeros(n)
    y[:min(n, len(x))] = x[:n]
    return y
def mix(*l):
    n = max(int(at * SR) + len(x) for at, x in l)
    y = np.zeros(n)
    for at, x in l:
        i = int(at * SR)
        y[i:i + len(x)] += x
    return y
def norm(x, peak=0.89):
    m = np.abs(x).max()
    y = x * (peak / m) if m > 0 else x
    n = min(len(y), int(0.004 * SR))
    y = y.copy()
    y[-n:] *= np.linspace(1, 0, n)
    return y
def modes(sec, fs, taus, amps):
    t = t_(sec)
    return sum(a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t / d) for f, d, a in zip(fs, taus, amps))
def soft(x, k): return np.tanh(x * k) / np.tanh(k)

CLIPS = []
def put(name, l, rate=SR, gain=1.0, each=False):
    l = [norm(x) for x in l] if each else (lambda m: [x * (0.89 / m) for x in l])(max(np.abs(x).max() for x in l))
    CLIPS.append((name, rate, gain, l))

# ---- what was recorded
for n in 'gun_ak47 gun_dbshotgun gun_m4a1 gun_mp5 gun_pistol gun_rifle gun_shotgun fol_mag_out fol_mag_in fol_pump fol_shell fol_bolt fol_dry fol_draw fol_click fol_bag fol_rip fol_xbow swing cloth hit_flesh hit_bullet hit_head imp_glass imp_wood_break imp_metal exp_near fs_dirt fs_grass fs_gravel fs_wood fs_water fs_leaves'.split():
    put(n, takes(n), each=True)
for n in 'gun_far exp_far imp_body pv_hurt pv_death thunder_far'.split(): put(n, takes(n, 32000), 32000, each=True)
for n in 'amb_day_wind wind_mid amb_night amb_day'.split(): put(n, takes(n, 32000), 32000, each=True)

# ---- a silenced shot: the real one with its crack taken off, the works of the gun over it
l = []
for n in ('gun_m4a1', 'gun_mp5', 'gun_m4a1', 'gun_pistol'):
    x = takes(n)[len(l) % 3][:int(0.42 * SR)]
    a = band(x, 130, 1500) * dec(len(x) / SR, 0.052) * 2.2 + band(x, 1500, 5200) * dec(len(x) / SR, 0.016) * 0.8
    hiss = band(noise(0.2), 900, 5200) * dec(0.2, 0.035) * 0.35
    clack = pad(band(takes('fol_bolt')[len(l) % 3][:int(0.09 * SR)], 900, 9000), int(0.1 * SR)) * 0.35
    l.append(norm(mix((0, norm(a)), (0.001, hiss), (0.028, clack))))
put('gun_hush', l)

# ---- rounds going by, and off things
l = []
for k in range(5):
    n = int(0.0004 * SR) + 6
    w = np.concatenate([np.linspace(0, 1, 5), np.linspace(1, -1, n), np.linspace(-1, 0, 5)])
    crack = np.convolve(pad(w, int(0.16 * SR)), [1.0])
    l.append(mix((0, crack), (0.0006, band(noise(0.16), 1800, 9000) * dec(0.16, 0.012) * 0.5), (0.004, band(noise(0.22), 300, 1500) * dec(0.22, 0.05) * 0.18)))
put('crack', l, each=True)
l = []
for k in range(5):
    d = rng.uniform(0.16, 0.26); t = t_(d)
    f = np.interp(t, [0, d], [rng.uniform(3200, 4200), rng.uniform(900, 1300)])
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = band(noise(d), 500, 6000) * 0.55 + np.sin(ph) * 0.12
    l.append(x * np.exp(-((t - d * 0.38) / (d * 0.2)) ** 2))
put('whiz', l, each=True)
l = []
for k in range(5):
    d = rng.uniform(0.45, 0.8); t = t_(d); f0 = rng.uniform(1900, 3300)
    f = f0 * np.exp(-t * rng.uniform(0.7, 1.7)) * (1 + 0.03 * np.sin(2 * np.pi * rng.uniform(18, 34) * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    ring = (np.sin(ph) + 0.45 * np.sin(ph * 2.01) + 0.2 * np.sin(ph * 3.4)) * np.exp(-t / 0.16)
    l.append(mix((0, ring * 0.5), (0, band(noise(0.05), 1500, 9000) * dec(0.05, 0.008))))
put('ricochet', l, each=True)

# ---- where rounds strike
def patter(sec, many, lo, hi, a):
    y = np.zeros(int(sec * SR) + 4000)
    for _ in range(many):
        i = int(rng.beta(1.2, 3.2) * sec * SR); n = int(rng.uniform(0.002, 0.012) * SR)
        y[i:i + n] += band(rng.standard_normal(n + 60), lo, hi)[60:] * np.exp(-np.arange(n) / (n * 0.3)) * rng.uniform(0.2, 1) * a
    return y
put('hit_stone', [mix((0, band(noise(0.09), 900, 7500) * dec(0.09, 0.011)), (0, band(noise(0.12), 180, 700) * dec(0.12, 0.022) * 0.9), (0.02, patter(0.35, 26, 1500, 8500, 0.35))) for _ in range(6)], each=True)
put('hit_dirt', [mix((0, tone(0.13, 170, 80) * dec(0.13, 0.03)), (0, band(noise(0.16), 150, 1700) * dec(0.16, 0.035) * 0.9), (0.03, patter(0.25, 12, 700, 4500, 0.2))) for _ in range(5)], each=True)
put('hit_wood', [mix((0, modes(0.2, np.array([310, 690, 1240, 2100]) * rng.uniform(0.85, 1.2), [0.035, 0.024, 0.014, 0.008], [1, 0.7, 0.5, 0.3])), (0, band(noise(0.08), 1000, 6500) * dec(0.08, 0.009) * 0.8), (0.015, patter(0.2, 9, 1200, 5000, 0.25))) for _ in range(5)], each=True)
put('hit_metal', [mix((0, modes(0.6, np.array([820, 1530, 2470, 3890, 5630]) * rng.uniform(0.8, 1.25), [0.13, 0.10, 0.07, 0.045, 0.03], [0.6, 0.8, 0.7, 0.5, 0.4])), (0, band(noise(0.05), 1500, 11000) * dec(0.05, 0.006) * 1.2)) for _ in range(6)], each=True)
def tink(f, tau): return modes(tau * 6, np.array([1, 1.47, 2.09, 2.76]) * f, np.array([1, 0.7, 0.45, 0.3]) * tau, [1, 0.6, 0.4, 0.25])
l = []
for k in range(6):
    f, at, a, parts = rng.uniform(3300, 4700), 0, 1.0, []
    for b in range(rng.integers(3, 6)): parts.append((at, tink(f * rng.uniform(0.96, 1.05), rng.uniform(0.018, 0.04)) * a)); at += rng.uniform(0.05, 0.13) * a ** 0.4; a *= rng.uniform(0.4, 0.65)
    l.append(mix(*parts))
put('case', l, each=True)
put('case_shell', [mix(*[(i * 0.09 + rng.uniform(0, 0.02), modes(0.08, [900, 1650, 2700], [0.02, 0.012, 0.007], [1, 0.6, 0.4]) * 0.55 ** i) for i in range(3)]) for _ in range(4)], each=True)

# ---- walls coming down
grav = takes('fs_gravel')
def rubble(sec, many, deep):
    y = np.zeros(int((sec + 1.2) * SR))
    for _ in range(many):
        g = grav[rng.integers(len(grav))]; r = rng.uniform(0.5, 1.05)
        g = np.interp(np.arange(0, len(g) - 1, r), np.arange(len(g)), g); i = int(rng.beta(1.3, 2.4) * sec * SR)
        y[i:i + len(g)] += g[:len(y) - i] * rng.uniform(0.25, 1)
    t = np.arange(len(y)) / SR
    return y / np.abs(y).max() + deep * band(rng.standard_normal(len(y)), 28, 130) * np.exp(-t / (sec * 0.5)) * np.minimum(1, t / 0.03) * 1.6
put('rubble', [rubble(0.9, 14, 0.25) for _ in range(4)], each=True)
put('crumble', [rubble(2.6, 60, 0.9) for _ in range(3)], each=True)
put('thud', [mix((0, tone(0.4, 88, 36) * dec(0.4, 0.09)), (0, band(noise(0.35), 60, 420) * dec(0.35, 0.06) * 1.1), (0.005, band(noise(0.12), 700, 4200) * dec(0.12, 0.02) * 0.3), (0.05, patter(0.5, 18, 700, 5200, 0.22))) for _ in range(4)], each=True)
put('groan', [mix((0, band(np.sin(2 * np.pi * np.cumsum(70 + 26 * np.interp(t_(1.7), np.linspace(0, 1.7, 14), rng.uniform(-1, 1, 14))) / SR) ** 3 + 0.35 * noise(1.7), 60, 900) * np.interp(t_(1.7), [0, 0.2, 1.1, 1.7], [0, 1, 0.8, 0])), (0.3, patter(1.2, 26, 600, 4000, 0.5))) for _ in range(3)], each=True)

# ---- feet on what nobody recorded
def foot(heel, scuff, lo, hi, tail):
    a = mix((0, tone(0.09, rng.uniform(105, 130), 62) * dec(0.09, 0.018, 0.002) * heel), (0.001, band(noise(0.05), 700, 4200) * dec(0.05, 0.007) * 0.6), (rng.uniform(0.035, 0.06), band(noise(tail), lo, hi) * np.exp(-((t_(tail) - tail * 0.35) / (tail * 0.24)) ** 2) * scuff))
    return a
put('fs_stone', [foot(1.0, 0.24, 1300, 7000, 0.12) for _ in range(12)], each=True)
put('fs_tile', [mix((0, foot(0.8, 0.14, 2000, 9000, 0.09)), (0, modes(0.06, [1500, 2600], [0.008, 0.006], [0.4, 0.3]))) for _ in range(10)], each=True)
put('fs_metal', [mix((0, foot(0.7, 0.12, 1500, 6000, 0.1)), (0, modes(0.45, np.array([240, 415, 760, 1290, 2010]) * rng.uniform(0.93, 1.07), [0.11, 0.09, 0.06, 0.04, 0.02], [0.6, 0.55, 0.4, 0.3, 0.15]))) for _ in range(10)], each=True)
def snow():
    d = rng.uniform(0.24, 0.32); y = np.zeros(int(d * SR) + 600)
    for i in np.sort(rng.beta(1.6, 2.2, 90) * d * SR).astype(int): n = rng.integers(60, 340); y[i:i + n] += rng.standard_normal(n)[:len(y) - i] * np.exp(-np.arange(n) / (n * 0.35))[:len(y) - i] * rng.uniform(0.2, 1)
    return band(y, 350, 4200) + 0.4 * pad(tone(0.1, 120, 70) * dec(0.1, 0.02), len(y))
put('fs_snow', [snow() for _ in range(12)], each=True)
def sand():
    d = rng.uniform(0.2, 0.28)
    return band(noise(d), 500, 5200) * np.exp(-((t_(d) - d * 0.3) / (d * 0.22)) ** 2) + 0.7 * pad(tone(0.09, 110, 70) * dec(0.09, 0.02, 0.003), int(d * SR))
put('fs_sand', [sand() for _ in range(12)], each=True)
put('land', [mix((0, tone(0.2, 100, 45) * dec(0.2, 0.045, 0.002)), (0, band(noise(0.16), 300, 2600) * dec(0.16, 0.025) * 0.5), (0.03, norm(takes('cloth')[k][:int(0.3 * SR)]) * 0.25)) for k in range(3)], each=True)
put('slide', [band(noise(0.72), 350, 4200) * np.interp(t_(0.72), [0, 0.04, 0.35, 0.72], [0, 1, 0.6, 0]) * (1 + 0.5 * np.interp(t_(0.72), np.linspace(0, 0.72, 40), rng.uniform(-1, 1, 40))) for _ in range(3)], each=True)

# ---- grenades, the bomb, the shots
put('pin', [mix((0, tink(2900, 0.02) * 0.6), (0.004, band(noise(0.04), 2000, 9000) * dec(0.04, 0.006)), (0.16, tink(2100, 0.03)), (0.163, band(noise(0.03), 1500, 7000) * dec(0.03, 0.005) * 0.7)) for _ in range(2)], each=True)
put('clink', [mix((0, modes(0.2, np.array([1480, 2650, 4100]) * rng.uniform(0.92, 1.08), [0.035, 0.022, 0.012], [1, 0.6, 0.4])), (0, band(noise(0.04), 400, 5000) * dec(0.04, 0.007))) for _ in range(4)], each=True)
put('beep', [soft(tone(0.09, 1960), 1.6) * np.interp(t_(0.09), [0, 0.003, 0.07, 0.09], [0, 1, 1, 0])], gain=0.6)
put('keys', [mix((0, soft(tone(0.07, f), 1.5) * np.interp(t_(0.07), [0, 0.003, 0.05, 0.07], [0, 1, 1, 0]) * 0.6), (0, band(noise(0.02), 2000, 8000) * dec(0.02, 0.003))) for f in (1210, 1340, 1480, 1630)], gain=0.6)
put('hiss', [band(noise(0.42), 1800, 9000) * np.interp(t_(0.42), [0, 0.012, 0.2, 0.42], [0, 1, 0.6, 0]) + pad(tone(0.05, 210, 120) * dec(0.05, 0.012), int(0.42 * SR)) for _ in range(2)], gain=0.8)
put('heart', [mix((0, tone(0.18, 62, 44) * dec(0.18, 0.05, 0.006)), (0.24, tone(0.2, 55, 40) * dec(0.2, 0.055, 0.006) * 0.75))])

# ---- the storm: rain in the open, rain on a roof, wind, thunder close by and further off. What goes round and round has its end laid over its beginning
def loop(x, over=0.8):
    n = int(over * SR); f = np.sqrt(np.linspace(0, 1, n)); y = x[:-n].copy(); y[:n] = y[:n] * f + x[-n:] * f[::-1]; return y
def knots(sec, many, lo, hi):  # a curve that wanders
    return np.interp(t_(sec), np.linspace(0, sec, many), rng.uniform(lo, hi, many))
def drops(sec, many, lo, hi, tau):
    y = np.zeros(int(sec * SR) + 9000)
    for _ in range(many):
        i = int(rng.uniform(0, sec) * SR); n = int(tau * 5 * SR); f = rng.uniform(lo, hi); t = np.arange(n) / SR
        y[i:i + n] += np.sin(2 * np.pi * f * t * (1 + 0.6 * t / tau * 0.2) + rng.uniform(0, 6)) * np.exp(-t / tau) * rng.uniform(0.1, 1) ** 2.2
    return y[:int(sec * SR)]
S = 6.8
put('rain_air', [loop(band(noise(S), 1100, 9500) * knots(S, 22, 0.75, 1.1) * 0.5 + band(noise(S), 350, 1400) * 0.22 + drops(S, 2600, 1500, 5200, 0.0035) * 0.55)], gain=0.55)
put('rain_roof', [loop(band(noise(S), 120, 620) * knots(S, 30, 0.7, 1.15) * 0.75 + band(noise(S), 620, 2600) * 0.16 + drops(S, 3000, 170, 620, 0.012) * 0.5 + drops(S, 900, 900, 2400, 0.004) * 0.25)], gain=0.55)
def windy(x, n):
    x = x[:n] if len(x) >= n else np.tile(x, n // len(x) + 1)[:n]
    return x
w_ = decode('wind_strong')
put('storm_wind', [loop(windy(norm(w_), int(8.4 * SR)) * knots(8.4, 14, 0.6, 1.0) + band(noise(8.4), 300, 900, 1) * knots(8.4, 16, 0.0, 0.16))], gain=0.5)
def rolls(sec, many, lo, hi, tail):
    y = np.zeros(int(sec * SR)); t = t_(sec); at = 0
    for k in range(many):
        a = rng.uniform(0.35, 1.0) * np.exp(-at / tail); d = rng.uniform(0.25, 0.9)
        y += band(noise(sec), lo * rng.uniform(0.8, 1.2), hi * rng.uniform(0.6, 1.25)) * a * np.exp(-np.maximum(0, t - at) / d) * np.clip((t - at) / rng.uniform(0.015, 0.09), 0, 1)
        at += rng.uniform(0.12, 0.75)
    return y
def fade(x, sec=0.9): n = int(sec * SR); y = x.copy(); y[-n:] *= np.linspace(1, 0, n) ** 1.5; return y
def near_():
    cracks = [(0, 1.0)] + [(rng.uniform(0.03, 0.42), rng.uniform(0.35, 0.85)) for _ in range(5)]
    tear = mix(*[(a, (band(noise(0.5), 700, 9000) * dec(0.5, 0.032) * 1.0 + band(noise(0.5), 160, 900) * dec(0.5, 0.07) * 1.2) * k) for a, k in cracks])
    return fade(soft(mix((0, tear * 0.9), (0.02, rolls(6.2, 9, 24, 150, 1.6) * 2.4), (0.05, rolls(4.2, 6, 90, 420, 0.9) * 0.7)), 1.5))
put('thunder_near', [near_() for _ in range(3)], each=True)
put('thunder', [fade(mix((0, rolls(7.4, 11, 22, 120, 2.6) * 2.0), (0.05, rolls(5.4, 7, 80, 330, 1.7) * 0.6))) for _ in range(3)], each=True)

# ---- an escalator: the hum of what drives it with its steps going by over that; how it wakes, how it stands again
def hump(sec, up, tau): t = t_(sec); return np.clip(t / up, 0, 1) * np.exp(-np.maximum(0, t - up) / tau)
def motor(sec, f): t = t_(sec); return sum(np.sin(2 * np.pi * f * h * t + h) * a for h, a in ((1, 0.7), (2, 1.0), (3, 0.35), (4, 0.5), (6, 0.22), (9, 0.1)))
def steps_(sec, every):
    y = np.zeros(int(sec * SR))
    for k in range(int(sec / every)):
        c = band(noise(0.09), 260, 1900) * dec(0.09, 0.016) * rng.uniform(0.7, 1.0) + tone(0.09, 150, 90) * dec(0.09, 0.02) * 0.7
        i = int((k * every + rng.uniform(0, 0.012)) * SR); y[i:i + len(c)] += c[:max(0, len(y) - i)]
    return y
E_ = 0.405 / 1.05
put('belt_run', [loop(motor(E_ * 13 + 0.8, 49) * 0.10 + band(noise(E_ * 13 + 0.8), 300, 2600) * 0.05 + steps_(E_ * 13 + 0.8, E_) * 0.35 + steps_(E_ * 13 + 0.8, E_ / 2) * 0.12)], gain=0.55)
put('belt_start', [mix((0, band(noise(0.05), 900, 6000) * dec(0.05, 0.004) * 0.8), (0.02, tone(0.12, 180, 70) * dec(0.12, 0.03) * 0.9), (0.05, tone(1.1, 34, 98) * hump(1.1, 0.5, 0.25) * 0.5), (0.05, band(noise(1.1), 200, 1800) * hump(1.1, 0.6, 0.22) * 0.25))], gain=0.7)
put('belt_stop', [mix((0, tone(1.2, 96, 28) * dec(1.2, 0.4, 0.02) * 0.5), (0, band(noise(1.2), 160, 1200) * dec(1.2, 0.3, 0.02) * 0.2), (0.95, band(noise(0.12), 200, 2200) * dec(0.12, 0.02) * 0.6), (0.95, tone(0.16, 90, 50) * dec(0.16, 0.04) * 0.8))], gain=0.6)

# ---- a lamp that is shot out: a pop, thin glass, what was in it crackles and is still
put('lamp_out', [mix((0, band(noise(0.05), 900, 7000) * dec(0.05, 0.006) * 1.2), (0, tone(0.08, 260, 90) * dec(0.08, 0.014) * 0.8), *[(rng.uniform(0.01, 0.22), modes(0.12, np.array([3100, 4700, 6900]) * rng.uniform(0.8, 1.3), [0.03, 0.02, 0.012], [0.5, 0.35, 0.2]) * rng.uniform(0.15, 0.5)) for _ in range(9)], *[(rng.uniform(0.0, 0.38), band(noise(0.02), 1500, 9000) * dec(0.02, 0.003) * rng.uniform(0.2, 0.8)) for _ in range(12)], (0.01, tone(0.3, 118, 104) * dec(0.3, 0.07, 0.004) * 0.35)) for _ in range(4)], each=True)

# ---- the aquarium: its glass as it cracks, all of it at once; water that runs, that squirts out of a hole; somebody in it, a fish on the floor
glass_ = takes('imp_glass')
def slow(x, r): return np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)
put('tank_crack', [mix(*[(rng.uniform(0, 0.16), band(noise(0.06), 1800, 11000) * dec(0.06, 0.006) * rng.uniform(0.3, 1)) for _ in range(7)], (0, modes(0.7, np.array([410, 640, 980, 1530]) * rng.uniform(0.85, 1.15), [0.16, 0.12, 0.07, 0.05], [0.5, 0.4, 0.3, 0.2])), (0.02, slow(norm(glass_[k % len(glass_)]), 0.62)[:int(0.5 * SR)] * 0.35)) for k in range(4)], each=True)
def rush(sec, a=1.0): return band(noise(sec), 140, 900) * knots(sec, int(sec * 9), 0.5, 1.2) * a + band(noise(sec), 900, 5200) * knots(sec, int(sec * 12), 0.15, 0.6) * a + drops(sec, int(260 * sec), 350, 1500, 0.02) * 0.35
def swell(sec, up, tau): t = t_(sec); return np.clip(t / up, 0, 1) * np.exp(-np.maximum(0, t - up) / tau)
put('tank_burst', [fade(soft(mix(*[(rng.uniform(0, 0.35), slow(norm(glass_[i % len(glass_)]), rng.uniform(0.5, 1.0)) * rng.uniform(0.4, 0.9)) for i in range(10)], (0, tone(1.2, 62, 30) * dec(1.2, 0.30, 0.004) * 1.6), (0.04, rush(5.0) * swell(5.0, 0.35, 1.5) * 1.4)), 1.3))])
put('water_rush', [loop(rush(5.4))], gain=0.7)
put('water_jet', [loop(band(noise(3.0), 1500, 8000) * knots(3.0, 60, 0.6, 1.1) * 0.6 + band(noise(3.0), 300, 1500) * 0.35 + drops(3.0, 500, 500, 2200, 0.012) * 0.4, 0.4)], gain=0.4)
put('wade', [fade(mix((0, band(noise(0.5), 250, 3600) * np.exp(-((t_(0.5) - 0.10) / 0.09) ** 2)), (0.05, drops(0.5, 60, 500, 2200, 0.014) * 0.7)), 0.2) for _ in range(5)], each=True)
put('flop', [mix((0, band(noise(0.12), 250, 2600) * dec(0.12, 0.016)), (0, tone(0.1, 150, 80) * dec(0.1, 0.02) * 0.7), (0.012, band(noise(0.07), 2500, 8000) * dec(0.07, 0.01) * 0.35)) for _ in range(5)], each=True)
def blips(sec, many):
    y = np.zeros(int(sec * SR) + 9000)
    for _ in range(many):
        d = rng.uniform(0.03, 0.09); f = rng.uniform(260, 900); i = int(rng.uniform(0, sec) * SR); b = tone(d, f, f * rng.uniform(1.3, 1.9)) * np.sin(np.pi * t_(d) / d) ** 2 * rng.uniform(0.15, 1)
        y[i:i + len(b)] += b
    return y[:int(sec * SR)]
put('bubbles', [loop(blips(5.6, 150) + band(noise(5.6), 90, 420) * 0.08, 0.5)], gain=0.4)

# ---- what the screens say (short and dry; nothing sings)
def bell(f, d, a=(1, 0.35, 0.18)): t = t_(d); return sum(k * np.sin(2 * np.pi * f * m * t) * np.exp(-t / (d * 0.22 / m)) for m, k in zip((1, 2.0, 3.01), a)) * np.minimum(1, t / 0.002)
put('ui_hover', [band(noise(0.02), 2500, 7000) * dec(0.02, 0.003) + pad(tone(0.02, 2400) * dec(0.02, 0.004), int(0.02 * SR)) * 0.5], gain=0.22)
put('ui_click', [mix((0, band(noise(0.03), 1200, 6500) * dec(0.03, 0.004)), (0, tone(0.06, 620, 380) * dec(0.06, 0.013) * 0.9))], gain=0.45)
put('ui_back', [mix((0, band(noise(0.03), 800, 4000) * dec(0.03, 0.005)), (0, tone(0.08, 420, 260) * dec(0.08, 0.018)))], gain=0.45)
put('ui_buy', [mix((0, bell(880, 0.35) * 0.7), (0.07, bell(1318, 0.5))) + 0], gain=0.45)
put('ui_no', [mix((0, soft(tone(0.09, 190), 2) * dec(0.09, 0.04)), (0.1, soft(tone(0.12, 150), 2) * dec(0.12, 0.05)))], gain=0.4)
put('mark', [mix((0, band(noise(0.018), 2600, 9500) * dec(0.018, 0.0028)), (0, tone(0.03, 1900, 1300) * dec(0.03, 0.006) * 0.55)) for _ in range(3)], gain=0.62)
put('mark_head', [mix((0, band(noise(0.02), 3000, 11000) * dec(0.02, 0.003)), (0, modes(0.16, [2350, 3710, 5200], [0.03, 0.02, 0.012], [0.8, 0.6, 0.35])))], gain=0.62)
put('mark_kill', [mix((0, band(noise(0.03), 900, 6000) * dec(0.03, 0.005)), (0, tone(0.13, 240, 90) * dec(0.13, 0.032)), (0.012, bell(1046, 0.26) * 0.35))], gain=0.7)
put('level_up', [mix(*[(i * 0.085, bell(f, 0.9) * 0.6) for i, f in enumerate((523, 659, 784, 1046))])], gain=0.5)
put('tick', [mix((0, band(noise(0.015), 2000, 6000) * dec(0.015, 0.002)), (0, tone(0.03, 1250) * dec(0.03, 0.006)))], gain=0.4)
put('go', [mix((0, bell(392, 0.5)), (0.11, bell(588, 0.8)))], gain=0.45)
def brass(f, d, att=0.03): t = t_(d); return sum(np.sin(2 * np.pi * f * h * t + 0.02 * h * np.sin(2 * np.pi * 5 * t)) / h ** 1.25 * np.minimum(1, t / (att * (1 + h * 0.25))) for h in range(1, 9)) * np.interp(t, [0, att, d * 0.7, d], [0, 1, 0.75, 0])
def chord(fs, d): return sum(brass(f, d) for f in fs)
put('win', [mix((0, chord((196, 247, 294), 0.32) * 0.6), (0.34, chord((220, 277, 330), 0.32) * 0.65), (0.68, chord((247, 294, 370, 494), 1.7) * 0.8), (0.68, tone(1.4, 62) * dec(1.4, 0.5, 0.004) * 3))], gain=0.5)
put('lose', [mix((0, chord((220, 262, 330), 0.5) * 0.6), (0.52, chord((196, 233, 294), 0.5) * 0.6), (1.04, chord((165, 196, 247), 1.7) * 0.7), (1.04, tone(1.5, 55) * dec(1.5, 0.5, 0.004) * 3))], gain=0.45)


# ---- fountains; the power of a house cut, and given back; the show in the hall: three notes that call for it, and its music, 24 seconds of it
put('fountain', [loop(band(noise(5.2), 700, 7600) * knots(5.2, 40, 0.65, 1.1) * 0.30 + band(noise(5.2), 130, 520) * 0.10 + drops(5.2, 1500, 900, 3900, 0.007) * 0.30)], gain=0.42)

# ---- out in the open: the wind in the leaves, a river, birds (whistles that slide, each kind its own way)
put('leaves', [loop(band(noise(9.4), 900, 6400, 1) * knots(9.4, 21, 0.22, 1.0) * 0.55 + band(noise(9.4), 170, 760, 1) * knots(9.4, 13, 0.3, 0.9) * 0.55)], gain=0.4)
put('river', [loop(band(noise(7.6), 230, 1700, 1) * knots(7.6, 46, 0.72, 1.05) * 0.55 + band(noise(7.6), 2300, 7000, 1) * knots(7.6, 60, 0.5, 1.0) * 0.12 + drops(7.6, 1700, 380, 1600, 0.013) * 0.34)], gain=0.5)
def whistle(sec, pts, hum_=0.0):
    t = t_(sec); f = np.interp(t / sec, np.linspace(0, 1, len(pts)), pts); f = f * (1 + hum_ * np.sin(2 * np.pi * 34 * t))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * np.clip(t / sec, 0, 1)) ** 0.7
def tit(k): a, b = 4300 * k, 3350 * k; return mix(*[(i * 0.27, mix((0, whistle(0.09, [a, a * 0.985])), (0.12, whistle(0.11, [b, b * 1.02]) * 0.8))) for i in range(int(rng.integers(3, 7)))])
def warble(k): return mix(*[(i * 0.082 + rng.uniform(0, 0.012), whistle(rng.uniform(0.05, 0.09), rng.uniform(2700, 5900, 3) * k) * rng.uniform(0.45, 1)) for i in range(int(rng.integers(9, 19)))])
def flute(k): return mix(*[(i * 0.31 + rng.uniform(0, 0.05), whistle(rng.uniform(0.14, 0.27), rng.uniform(1750, 2900, 3) * k, rng.choice([0, 0, 0.02])) * rng.uniform(0.6, 1)) for i in range(int(rng.integers(3, 6)))])
def tsip(k): return mix((0, whistle(0.05, [6400 * k, 5200 * k])), (rng.uniform(0.3, 0.6), whistle(0.05, [6300 * k, 5150 * k]) * 0.7))
put('bird', [f(k) for f, k in ((tit, 1.0), (warble, 1.0), (flute, 1.0), (tsip, 1.0), (tit, 1.09), (warble, 0.86), (flute, 0.9), (tsip, 0.93), (warble, 1.12), (flute, 1.1))], each=True, gain=0.5)
# (a round into water)
put('plop', [mix((0, band(noise(0.22), 500, 5200) * dec(0.22, 0.045, 0.002)), (0.01, tone(0.16, rng.uniform(320, 420), rng.uniform(640, 900)) * dec(0.16, 0.035, 0.004) * 0.7), (0.05, drops(0.35, 34, 700, 2600, 0.008) * 0.5)) for _ in range(4)], each=True, gain=0.8)
def clunk(f=1.0): return mix((0, band(noise(0.10), 500, 5200) * dec(0.10, 0.007) * 0.9), (0, tone(0.22, 130 * f, 44 * f) * dec(0.22, 0.05) * 1.1), (0.012, modes(0.3, np.array([310, 540, 890]) * f, [0.07, 0.05, 0.03], [0.4, 0.3, 0.2])))
put('power_off', [mix((0, clunk()), (0.02, sum(np.sin(2 * np.pi * h * np.cumsum(np.interp(t_(2.4), [0, 0.15, 2.4], [100, 96, 17])) / SR) * a for h, a in ((1, 0.5), (2, 0.35), (3, 0.14))) * dec(2.4, 0.8, 0.01) * 0.5), *[(q, clunk(1.5) * 0.28) for q in (0.24, 0.41, 0.72)])], gain=0.95)
put('power_on', [mix((0, clunk(0.9)), *[(q, clunk(1.4) * 0.35) for q in (0.35, 0.62, 1.0)], (0.05, sum(np.sin(2 * np.pi * h * np.cumsum(np.interp(t_(1.8), [0, 1.0, 1.8], [22, 100, 100])) / SR) * a for h, a in ((1, 0.5), (2, 0.35), (3, 0.14))) * np.interp(t_(1.8), [0, 0.8, 1.8], [0, 0.45, 0])))], gain=0.95)
put('show_call', [mix(*[(k * 0.32, bell(f, 1.6) * 0.6) for k, f in enumerate((587.3, 880.0, 1174.7))])], gain=0.7)
def show_():
    beat, N = 0.5, int(24 * SR)
    y, duck = np.zeros(N + SR), np.ones(N + SR)
    def at(sec, x, a=1.0, bus=None):
        i = int(sec * SR); n = min(len(x), len(y) - i); (y if bus is None else bus)[i:i + n] += x[:n] * a
    def saw(f, d, cut=9000): t = t_(d); return sum(np.sin(2 * np.pi * f * h * t + h * 0.7) / h for h in range(1, max(2, min(26, int(cut / f)))))
    def pluck(f, d, tau, cut): return band(saw(f, d, 8000), 40, cut) * dec(d, tau, 0.002)
    kick = tone(0.34, 165, 44) * dec(0.34, 0.11, 0.0006) * 1.25 + band(noise(0.34), 1500, 7000) * dec(0.34, 0.004) * 0.25
    clap = sum(np.roll(band(noise(0.22), 900, 6500), int(k * 0.011 * SR)) * dec(0.22, 0.05, 0.001) for k in range(3)) * 0.42
    hat, ride = band(noise(0.07), 7000, 16000) * dec(0.07, 0.014) * 0.55, band(noise(0.24), 6500, 15000) * dec(0.24, 0.075) * 0.42
    crash = band(noise(2.6), 3200, 14000) * dec(2.6, 0.75, 0.002) * 0.6
    roots, minor = [73.42, 58.27, 87.31, 65.41], [1, 0, 0, 0]
    tones = lambda k: [roots[k] * 4 * r for r in ((1, 2 ** (3 / 12), 2 ** (7 / 12), 2) if minor[k] else (1, 2 ** (4 / 12), 2 ** (7 / 12), 2))]
    bed = np.zeros(N + SR)
    # it goes dark: something that falls, something that rises
    at(0, tone(1.7, 92, 26) * dec(1.7, 0.7, 0.004) * 1.1); at(0, crash, 0.5)
    r = t_(2.0); at(0, band(noise(2.0), 500, 9000) * (r / 2.0) ** 2.2 * 0.5)
    for k in range(8): at(1.0 + k * 0.125, clap, 0.18 + 0.09 * k)
    full = lambda b: 20 <= b < 36
    for b in range(4, 44):
        sec, bar = b * beat, (b // 4) % 4
        if not 36 <= b < 40:
            at(sec, kick, 1.0); i = int(sec * SR); d = 1 - 0.72 * np.exp(-t_(0.5) / 0.13); duck[i:i + len(d)] = d
        if b >= 12 and b % 2 and not 36 <= b < 40: at(sec, clap, 0.95)
        for q in range(4):
            if b >= 12: at(sec + q * 0.125, ride if q == 2 else hat, 0.8 if full(b) or b >= 40 else 0.5)
            # the bass between the kicks, the figure over it
            if q and not 36 <= b < 40: at(sec + q * 0.125, pluck(roots[bar], 0.17, 0.075, 520 if full(b) else 300), 0.62, bed)
            n = (b * 4 + q) % 16; f = (tones(bar) + [tones(bar)[1] * 2, tones(bar)[2] * 2])[[0, 2, 3, 2, 4, 3, 2, 3, 5, 3, 2, 4, 3, 2, 1, 2][n]]
            at(sec + q * 0.125, pluck(f, 0.3, 0.085, 1500 + 120 * max(0, b - 4) if b < 36 else 2600), 0.20 if full(b) else 0.26, bed)
        if b % 4 == 0 and b >= 12:
            for f in tones(bar)[:3]:
                for det in (0.994, 1.0, 1.007): at(sec, band(saw(f * det, 2.05, 5200), 160, 3600 if full(b) or b >= 40 else 1500) * np.interp(t_(2.05), [0, 0.05, 1.9, 2.05], [0, 1, 0.9, 0]), 0.075 if full(b) else 0.05, bed)
    # over the loudest of it a tune
    for b, l, semi in ((20, 1.5, 12), (21.5, 0.5, 15), (22, 1.5, 19), (23.5, 0.5, 17), (24, 1.5, 15), (25.5, 0.5, 14), (26, 2, 10), (28, 1.5, 12), (29.5, 0.5, 15), (30, 1.5, 24), (31.5, 0.5, 22), (32, 1.5, 19), (33.5, 0.5, 17), (34, 2, 19)):
        f = 293.66 * 2 ** (semi / 12)
        for det in (0.995, 1.005): at(b * beat, band(saw(f * det / 2, l * beat, 7000), 250, 5200) * np.interp(t_(l * beat), [0, 0.012, l * beat * 0.7, l * beat], [0, 1, 0.7, 0]), 0.13, bed)
    r = t_(4.0); at(18, band(noise(4.0), 700, 10000) * (r / 4.0) ** 2.6 * 0.42)
    for k in range(32): at(18 + 2 + k * 0.0625, clap, 0.10 + 0.016 * k)
    for b in (4, 20, 40): at(b * beat, crash, 0.75)
    # the end: one stroke of all of it
    at(22, kick, 1.3); at(22, crash, 1.0); at(22, tone(1.6, 73.42, 36.7) * dec(1.6, 0.5, 0.003), 0.9)
    for f in tones(0): at(22, band(saw(f, 2.0, 7000), 150, 4200) * dec(2.0, 0.55, 0.004), 0.16)
    y += bed * duck
    y = y[:N]; y[-int(0.4 * SR):] *= np.linspace(1, 0, int(0.4 * SR))
    return soft(y / np.max(np.abs(y)) * 1.25, 1.2)
put('show_music', [show_()], gain=0.95)

# ---------------------------------------------------------------- vehicles. What goes on and on is made as a ring: it runs over its end into its beginning, so nothing is heard there
def ring_noise(sec, lo, hi, tilt=0.0):   # between lo and hi; tilt: dB an octave
    n = int(sec * SR); f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1.0)
    g = (f / max(lo, 20)) ** (tilt / 6.02) / np.sqrt(1 + (lo / f) ** 8) / np.sqrt(1 + (f / hi) ** 8)
    x = np.fft.irfft(g * np.exp(1j * rng.uniform(0, 2 * np.pi, len(f))), n)
    return x / np.std(x)
def ring_knocks(sec, many, f, late=0.0):   # so many knocks in that time, each as f(k) has it
    n = int(sec * SR); y = np.zeros(n)
    for k in range(many):
        c = f(k); i = int((k + rng.uniform(0, late)) * n / many)
        np.add.at(y, (i + np.arange(len(c))) % n, c)
    return y
def ring_curve(sec, many, lo, hi): p = rng.uniform(lo, hi, many); return np.interp(np.linspace(0, many, int(sec * SR), endpoint=False), np.arange(many + 1), np.append(p, p[0]))
def ring_tone(sec, fs, amps):
    t = t_(sec); return sum(a * np.sin(2 * np.pi * round(f * sec) / sec * t + rng.uniform(0, 6)) for f, a in zip(fs, amps))
def lvl(x, a=1.0): return x / np.std(x) * a
def engine(sec, many, fs, taus, amps, cyl, rasp, uneven=0.12):
    a_ = rng.uniform(1 - uneven, 1 + uneven, cyl); d = rng.uniform(0.97, 1.03, cyl)
    def one(k):
        j = k % cyl; n = 0.16
        return a_[j] * (sum(a * np.sin(2 * np.pi * f * d[j] * t_(n)) * np.exp(-t_(n) / u) for f, u, a in zip(fs, taus, amps)) + band(noise(n), rasp[0], rasp[1]) * dec(n, rasp[2], 0.001) * rasp[3])
    return ring_knocks(sec, many, one)
S = 3.0
put('eng_tank', [soft(lvl(engine(S, 204, [84, 168, 335, 640], [0.024, 0.018, 0.011, 0.006], [0.42, 1.0, 0.85, 0.5], 12, (700, 3600, 0.004, 0.42)), 1.0) * ring_curve(S, 9, 0.9, 1.1) + ring_noise(S, 40, 260, -2) * 0.42 + ring_noise(S, 300, 2600, -4) * 0.22 + ring_tone(S, [1180, 1770, 2360, 3540], [0.13, 0.05, 0.07, 0.03]) * ring_curve(S, 7, 0.8, 1.1), 0.42)], gain=0.44)
put('eng_jeep', [soft(lvl(engine(S, 330, [125, 250, 490, 930], [0.015, 0.011, 0.007, 0.004], [0.45, 1.0, 0.75, 0.42], 8, (1200, 5200, 0.0022, 0.55)), 1.0) * ring_curve(S, 8, 0.92, 1.08) + ring_noise(S, 60, 300, -2) * 0.30 + ring_noise(S, 500, 3400, -5) * 0.18, 0.45)], gain=0.36)
put('eng_bike', [soft(lvl(engine(S, 186, [150, 320, 690, 1450], [0.016, 0.010, 0.006, 0.003], [0.9, 1.0, 0.75, 0.4], 2, (1500, 7000, 0.0035, 0.5), 0.2), 1.0) + ring_noise(S, 60, 300, -3) * 0.22 + ring_noise(S, 900, 4200, -4) * 0.12, 0.7)], gain=0.32)
S = 2.4
def link(k):
    n = 0.12; a = rng.uniform(0.35, 1.0)
    return a * (sum(np.sin(2 * np.pi * f * rng.uniform(0.96, 1.04) * t_(n)) * np.exp(-t_(n) / u) * g for f, u, g in ((290, 0.022, 0.8), (640, 0.016, 0.7), (1320, 0.011, 0.45), (2650, 0.007, 0.28))) + tone(n, 130, 80) * dec(n, 0.020) * 0.7 + band(noise(n), 900, 5200) * dec(n, 0.006) * 0.5)
def squeal(k): n = rng.uniform(0.07, 0.16); f = rng.uniform(1500, 2500); return np.sin(2 * np.pi * np.cumsum(np.linspace(f, f * rng.uniform(0.9, 1.15), int(n * SR))) / SR) * np.sin(np.pi * np.linspace(0, 1, int(n * SR))) * rng.uniform(0.0, 0.30) ** 1.3
put('trk_tank', [soft(lvl(ring_knocks(S, 50, link, 0.25), 1.0) + ring_noise(S, 60, 300, -2) * 0.45 + lvl(ring_knocks(S, 7, squeal, 0.8), 0.22), 0.4)], gain=0.42)
put('turret', [ring_tone(2.0, [205, 410, 820, 1230, 1640, 2460], [0.5, 1.0, 0.55, 0.35, 0.18, 0.08]) * ring_curve(2.0, 9, 0.9, 1.05) + ring_noise(2.0, 500, 3200, -3) * 0.30], gain=0.30)
put('tyres', [ring_noise(2.6, 90, 1100, -4) * ring_curve(2.6, 26, 0.7, 1.15) + ring_noise(2.6, 1200, 5200, -4) * 0.14 * ring_curve(2.6, 31, 0.4, 1.3)], gain=0.55)
def slap(k):
    n = 0.10; a = [1.0, 0.86, 0.95, 0.82, 0.9][k % 5]
    return a * (band(noise(n), 130, 950) * dec(n, 0.012, 0.002) * 2.2 + tone(n, 150, 82) * dec(n, 0.018, 0.002) * 0.75 + band(noise(n), 900, 4200) * dec(n, 0.006, 0.001) * 0.6)
S = 2.0
put('rotor', [soft(lvl(ring_knocks(S, 50, slap), 1.0) + ring_noise(S, 90, 700, -3) * 0.30, 0.5)], gain=0.50)
put('turbine', [ring_tone(S, [2940, 5210, 5880, 8820], [0.55, 0.4, 0.3, 0.12]) * ring_curve(S, 11, 0.85, 1.1) + ring_noise(S, 2600, 9000, -2) * 0.45 + ring_noise(S, 200, 900, -4) * 0.35], gain=0.34)
def round_(k): n = 0.05; return rng.uniform(0.85, 1.0) * (band(noise(n), 190, 1700) * dec(n, 0.006) * 2.4 + band(noise(n), 1500, 8000) * dec(n, 0.0030) * 1.9 + tone(n, 190, 105) * dec(n, 0.008) * 0.55)
put('minigun', [soft(lvl(ring_knocks(1.0, 52, round_), 1.0) + ring_tone(1.0, [210, 420, 630], [0.08, 0.10, 0.05]) + ring_noise(1.0, 120, 900, -3) * 0.18, 0.6)], gain=0.62)
S = 3.2
put('eng_jet', [soft(ring_noise(S, 45, 620, -3) * ring_curve(S, 17, 0.88, 1.1) + ring_noise(S, 700, 5200, -5) * 0.55 + ring_tone(S, [1760, 2640, 3520, 5280], [0.16, 0.12, 0.10, 0.05]), 0.35)], gain=0.52)
def crackle(k): n = 0.05; return rng.uniform(0, 1) ** 2.5 * (band(noise(n), 80, 1400) * dec(n, 0.010, 0.0008))
put('roar', [soft(ring_noise(S, 40, 380, -3) * ring_curve(S, 23, 0.8, 1.15) + lvl(ring_knocks(S, 260, crackle, 1.0), 0.55) + ring_noise(S, 400, 2600, -5) * 0.30, 0.45)], gain=0.60)
# what they fire
def boom(k):
    d = 3.0
    x = band(noise(d), 18, 85) * dec(d, 0.34, 0.002) * 1.9 + band(noise(d), 85, 700) * dec(d, 0.13) * 3.6 + band(noise(d), 560, 9500) * dec(d, 0.030) * 2.6 + tone(d, 120, 34) * dec(d, 0.16) * 0.9 + band(noise(d), 70, 620) * dec(d, 0.85, 0.05) * 0.62 + band(noise(d), 500, 2600) * dec(d, 0.45, 0.04) * 0.07
    return fade(soft(mix((0, x), (0.30, modes(0.5, [510, 1120, 1870, 2900], [0.10, 0.07, 0.05, 0.03], [0.14, 0.10, 0.06, 0.04]))), 1.7), 0.5)
put('cannon', [boom(k) for k in range(3)], each=True)
put('cannon_far', [fade(band(noise(3.4), 18, 130) * dec(3.4, 0.55, 0.012) * 2.4 + rolls(3.4, 5, 24, 170, 0.8) * 0.8) for _ in range(2)], each=True)
l = []
for k in range(4):
    x = slow(takes('gun_rifle')[k % len(takes('gun_rifle'))], 0.80); x = norm(pad(x, int(0.75 * SR)))
    l.append(fade(soft(mix((0, x * 0.75), (0, tone(0.30, 135, 42) * dec(0.30, 0.060) * 1.25), (0, band(noise(0.5), 260, 5200) * dec(0.5, 0.020) * 0.8), (0, band(noise(0.7), 90, 800) * dec(0.7, 0.14) * 0.55)), 1.5), 0.12))
put('gun_heavy', l, each=True)
put('gun_heavy_far', [fade(band(slow(x, 0.78), 40, 1300), 0.2) for x in takes('gun_far')[:3]], each=True)
put('gun_coax', [fade(soft(mix((0, norm(x[:int(0.42 * SR)])), (0, tone(0.16, 165, 70) * dec(0.16, 0.030) * 0.6), (0.030, band(noise(0.05), 1200, 6000) * dec(0.05, 0.006) * 0.25)), 1.4), 0.08) for x in (takes('gun_ak47') + takes('gun_m4a1'))[:4]], each=True)
def leaves(k):
    d = 1.25; t = t_(d); x = noise(d)
    return fade(mix((0, band(noise(0.25), 200, 7000) * dec(0.25, 0.018) * 1.1), (0, band(x, 260, 2400) * np.clip(t / 0.02, 0, 1) * np.exp(-t / 0.26) * 1.0), (0, band(x, 2400, 9000) * np.clip(t / 0.01, 0, 1) * np.exp(-t / 0.12) * 0.55), (0, band(noise(d), 45, 260) * np.exp(-t / 0.20) * 1.2)), 0.3)
put('rocket_out', [leaves(k) for k in range(3)], each=True)
# getting in and out of them, what is loaded, what they run into
put('hatch', [mix((0, clunk(0.75)), (0.20, band(noise(0.22), 700, 2600) * swell(0.22, 0.10, 0.05) * 0.18), (0.42, clunk(0.55) * 1.1), (0.42, modes(0.5, [330, 710, 1240, 2100], [0.14, 0.10, 0.06, 0.04], [0.30, 0.24, 0.14, 0.08]))) for _ in range(2)], each=True)
put('door', [mix((0, band(noise(0.06), 900, 5200) * dec(0.06, 0.008) * 0.7), (0.05, modes(0.12, [900, 1750, 2600], [0.02, 0.015, 0.01], [0.2, 0.15, 0.1])), (0.34, band(noise(0.25), 90, 900) * dec(0.25, 0.035) * 1.5), (0.34, tone(0.25, 150, 80) * dec(0.25, 0.045) * 0.6), (0.355, band(noise(0.05), 1200, 5200) * dec(0.05, 0.006) * 0.4)) for _ in range(3)], each=True)
put('breech', [mix((0, band(noise(0.30), 700, 3600) * swell(0.30, 0.16, 0.05) * 0.22), (0.24, clunk(0.6)), (0.245, modes(0.6, [410, 930, 1610, 2750], [0.16, 0.12, 0.07, 0.04], [0.42, 0.34, 0.20, 0.10])), (0.40, band(noise(0.05), 1200, 6000) * dec(0.05, 0.006) * 0.4)) for _ in range(2)], each=True)
def smash(k):
    l_ = [(0, band(noise(0.8), 160, 2600) * dec(0.8, 0.13) * 1.1), (0, tone(0.35, 92, 40) * dec(0.35, 0.07) * 1.4)]
    for _ in range(17): f = rng.uniform(210, 2900); l_.append((rng.uniform(0, 0.30) ** 1.4, modes(0.35, [f, f * 1.51, f * 2.23], [rng.uniform(0.02, 0.09)] * 3, [0.5, 0.35, 0.2]) * rng.uniform(0.2, 0.8)))
    return fade(soft(mix(*l_), 1.3), 0.2)
put('crunch', [smash(k) for k in range(4)], each=True)

# ---------------------------------------------------------------- four bits a step
STEP = np.array([7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767])
NEXT = np.array([-1, -1, -1, -1, 2, 4, 6, 8])
B = 512
def pack(x):
    n = (len(x) + B - 1) // B
    s = np.zeros((n, B), np.int64)
    s.reshape(-1)[:len(x)] = np.clip(np.round(x * 32767), -32768, 32767)
    d = np.abs(np.diff(s[:, :9], axis=1)).max(axis=1)
    k = np.clip(np.searchsorted(STEP, d / 1.6), 0, 88)
    v = s[:, 0].copy()
    o = np.zeros((n, 4 + B // 2), np.uint8)
    o[:, 0] = v & 255; o[:, 1] = (v >> 8) & 255; o[:, 2] = k
    for i in range(1, B):
        e = s[:, i] - v
        q = STEP[k]
        neg = e < 0
        a = np.abs(e)
        c = np.zeros(n, np.int64); dd = q >> 3
        for bit, sh in ((4, 0), (2, 1), (1, 2)):
            w = q >> sh
            y = a >= w
            c += bit * y; dd += w * y; a = a - w * y
        v = np.clip(np.where(neg, v - dd, v + dd), -32768, 32767)
        k = np.clip(k + NEXT[c], 0, 88)
        nib = (c + 8 * neg).astype(np.uint8)
        b = 4 + (i - 1) // 2
        o[:, b] |= nib << 4 if (i - 1) & 1 else nib
    return o.tobytes()

w = bytearray(b'OGSN' + struct.pack('<I', len(CLIPS)))
total = 0
for name, rate, gain, l in CLIPS:
    at, tk, parts = 0, [], []
    for x in l:
        tk.append((at, len(x))); parts.append(x); at += len(x)
        z = np.zeros((-at) % B)  # (each take begins with a block of its own: nothing of one is heard in the next)
        parts.append(z); at += len(z)
    a = np.concatenate(parts)
    p = pack(a)
    w += struct.pack('<H', len(name)) + name.encode() + struct.pack('<IfII', rate, gain, len(a), len(tk))
    for t in tk: w += struct.pack('<II', *t)
    w += struct.pack('<I', len(p)) + p
    total += len(a) / rate
open(out, 'wb').write(w)
print(len(CLIPS), 'sounds,', round(total), 's,', round(len(w) / 1e6, 1), 'MB')
