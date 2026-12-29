# The lobby's pictures (client/ui/art front-*.jpg) put together from what bake-front.mjs drew: smoke, fire, sparks, and the soldiers in front.
# usage: python3 scripts/bake-front.py [/tmp/front]
import sys
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageEnhance
SRC, OUT = (sys.argv[1] if len(sys.argv) > 1 else '/tmp/front') + '/', 'client/ui/art/'
rng = np.random.default_rng(7)
def smoke(w, h, step):
    a, k = np.zeros((h, w)), 1.0
    while step > 4:
        g = Image.fromarray((rng.random((h // step + 3, w // step + 3)) * 255).astype('uint8')).resize((w + step * 2, h + step * 2), Image.BICUBIC)
        a += np.asarray(g, float)[step:step + h, step:step + w] / 255 * k
        step, k = step // 2, k * 0.55
    return (a - a.min()) / (a.max() - a.min())
def glow(w, h, x, y, rx, ry):
    Y, X = np.mgrid[0:h, 0:w]
    return np.exp(-(((X - x) / rx) ** 2 + ((Y - y) / ry) ** 2))
def back(w, h, fires, dark=1.0):
    n, m = smoke(w, h, max(64, w // 5)), smoke(w, h, max(48, w // 9))
    c = np.zeros((h, w, 3)) + np.array([5, 9, 15])
    c += (n ** 2)[..., None] * np.array([20, 36, 60]) * dark
    low = np.linspace(0, 1, h)[:, None] ** 2.2
    c += (low * m ** 1.6)[..., None] * np.array([22, 58, 112])
    for x, y, rx, ry, k in fires:
        g = glow(w, h, x, y, rx, ry) * (0.35 + 0.9 * m)
        c += g[..., None] * np.array([190, 46, 26]) * k + (g ** 3)[..., None] * np.array([90, 80, 40]) * k
    return Image.fromarray(np.clip(c, 0, 255).astype('uint8'))
def sparks(im, n, size=1.0, box=None):
    d, lay = None, Image.new('RGB', im.size)
    d = ImageDraw.Draw(lay)
    x0, y0, x1, y1 = box or (0, 0, *im.size)
    for _ in range(n):
        x, y, l, a = rng.uniform(x0, x1), rng.uniform(y0, y1), rng.uniform(3, 17) * size, rng.uniform(-0.75, -0.15)
        c = [(255, 122, 40), (230, 78, 26), (255, 176, 84)][rng.integers(3)]
        d.line([x, y, x + l * np.cos(a), y + l * np.sin(a)], fill=c, width=max(1, int(rng.uniform(1, 4) * size)))
    soft = lay.filter(ImageFilter.GaussianBlur(5 * size))
    a = np.asarray(im, float) + np.asarray(lay.filter(ImageFilter.GaussianBlur(0.8)), float) * 0.9 + np.asarray(soft, float) * 1.6
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))
def put(im, name, x, y, k, bright=1.0, flip=False, fade=0):
    p = Image.open(SRC + name).convert('RGBA')
    if flip: p = p.transpose(Image.FLIP_LEFT_RIGHT)
    p = p.resize((int(p.width * k), int(p.height * k)), Image.LANCZOS)
    a = np.asarray(p, float).copy()
    a[..., :3] *= bright
    if fade: # (into the smoke at the foot)
        a[..., 3] *= np.clip((p.height - np.arange(p.height)) / (p.height * fade), 0, 1)[:, None] ** 0.8
    p = Image.fromarray(np.clip(a, 0, 255).astype('uint8'), 'RGBA')
    im.paste(p, (int(x), int(y)), p)
    return im
im = back(1920, 1080, [(1640, 330, 330, 190, 1.0), (1420, 480, 420, 90, 0.5)])
im = put(im, 'men.png', 1190, 60, 1.18, 0.95, fade=0.4)
im = sparks(im, 60, 1.1)
im.save(OUT + 'front-back.jpg', quality=84, optimize=True, progressive=True)
def tile(name, w, h, fires, parts, n=8):
    t = back(w, h, fires)
    for q in parts: t = put(t, *q[:5], **(q[5] if len(q) > 5 else {}))
    sparks(t, n, 0.8).save(OUT + f'front-{name}.jpg', quality=84, optimize=True)
tile('shop', 420, 324, [(330, 40, 160, 90, 0.5)], [('gun2.png', -6, 40, 0.92, 1.05), ('gun0.png', 10, 110, 0.92, 1.25), ('gun1.png', -10, 196, 0.96, 1.25)], 5)
tile('inv', 420, 324, [(60, 60, 150, 110, 0.7)], [('two.png', -10, 10, 0.78, 1.15)])
tile('quick', 846, 636, [(423, 250, 330, 200, 1.15)], [('duel.png', -28, 10, 1.0, 0.95, {'fade': 0.25})], 34)
tile('profile', 420, 324, [(210, 110, 130, 90, 0.35)], [('one.png', -60, 0, 0.8, 1.2)], 3)
fire = back(420, 324, [(300, 220, 200, 130, 1.5), (110, 260, 160, 90, 1.0)])
sparks(put(fire, 'two.png', -120, -6, 0.8, 0.9, flip=False), 26, 0.9).save(OUT + 'front-rank.jpg', quality=84, optimize=True)
