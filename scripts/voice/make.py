# The bots' voices (shared/botvoice.js), made with Kokoro, an open text-to-speech model (Apache 2.0): every line in every voice, put through a cheap
# headset, one pack a voice. usage: make.py <kokoro.onnx> <voices.bin> [voice numbers]
# client/public/voice/<n>.bin: the clips one after the other, each a whole ogg file; shared/voxindex.js: where each begins and how long it lasts.
import sys, os, json, subprocess, tempfile, io
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
J = json.loads(subprocess.check_output(['node', '-e', "import('%s/shared/botvoice.js').then(m => console.log(JSON.stringify({ v: m.VOICES, l: m.LINES })))" % os.path.abspath(R)]))
k = Kokoro(sys.argv[1], sys.argv[2])
rng = np.random.default_rng(4)
for n in map(int, sys.argv[3:] or range(len(J['v']))):
    v, pack, idx = J['v'][n], io.BytesIO(), []
    for i, l in enumerate(J['l']):
        yell, pitch, speed = l['yell'], v['pitch'] * (1.09 if l['yell'] else 1), v['speed'] * (1.12 if l['yell'] else 1)
        a, sr = k.create(l['text'], voice=v['from'], speed=min(2, speed / pitch), lang='en-gb' if v['from'][0] == 'b' else 'en-us')
        a = np.asarray(a, dtype=np.float32)
        loud = np.nonzero(np.abs(a) > 0.012)[0]
        if len(loud): a = a[max(0, loud[0] - 400):loud[-1] + 1600]
        # a voice that breaks: it jumps up and back as it goes; anybody's, yelling, climbs
        t = np.arange(len(a)) / sr
        rate = np.full(len(a), pitch)
        if yell: rate *= 1 + 0.07 * np.clip(np.sin(t * 5 + i), 0, 1)
        if v.get('squeak'):
            for _ in range(1 + len(a) // sr):
                s = int(rng.integers(0, max(1, len(a) - sr // 6)))
                rate[s:s + int(sr * 0.13)] *= 1.38
            rate = np.convolve(np.pad(rate, 300, mode='edge'), np.ones(601) / 601, 'valid')
        pos = np.cumsum(rate); pos = pos[pos < len(a) - 1]
        a = np.interp(pos, np.arange(len(a)), a)
        a = a / (np.abs(a).max() + 1e-6)
        if yell: a = np.tanh(a * 5) * 0.95  # (closer to the microphone than it can take)
        with tempfile.TemporaryDirectory() as d:
            sf.write(d + '/a.wav', a, sr)
            f = 'highpass=f=230,lowpass=f=%d,acompressor=threshold=-20dB:ratio=5:attack=4:release=90:makeup=%d,alimiter=limit=0.9' % (4200 if yell else 5200, 5 if yell else 3)
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', d + '/a.wav', '-af', f, '-ar', '24000', '-ac', '1', '-c:a', 'libopus', '-b:a', '22k', '-application', 'voip', d + '/a.ogg'], check=True)
            b = open(d + '/a.ogg', 'rb').read()
        idx.append([pack.tell(), len(b), round(len(a) / sr, 2)])
        pack.write(b)
    os.makedirs(R + '/client/public/voice', exist_ok=True)
    open(R + '/client/public/voice/%d.bin' % n, 'wb').write(pack.getvalue())
    json.dump(idx, open('/tmp/tts/idx_%d.json' % n, 'w'))
    print(n, len(idx), pack.tell(), flush=True)
