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
for n in 'amb_day_wind wind_mid wind_strong amb_night amb_day'.split(): put(n, takes(n, 32000), 32000, each=True)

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
