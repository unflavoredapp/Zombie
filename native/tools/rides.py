"""Cars and what else has pictures of its own (client/models/cars, drop: *.bin), taken apart for tools/models.cpp and tools/pics.cpp: every one's pictures
laid on one sheet, its corners written out.   rides.py <client/models> <raw dir>  ->  rides.raw, ride0.rgba ..."""
import io, json, struct, sys
import numpy as np
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
N, PAD = 1024, 8
WHAT = ['cars/pickup', 'cars/coupe', 'cars/charger_ev', 'cars/saloon', 'cars/suv_a', 'drop/plane', 'drop/crate', 'drop/chute', 'drop/plate']
# where each picture goes on the sheet: left, top, width, height (of it)
SHEETS = {
    'pickup': {'skin': (0, 0, 1, .5), 'inside': (0, .5, .5, .5), 'wheel': (.5, .5, .5, .5)},
    'saloon': {'body': (0, 0, .5, .5), 'livery': (.5, 0, .5, .5), 'number': (0, .5, .5, .25), 'wheel': (.5, .5, .5, .5)},
    'crate': {'k2': (0, 0, .5, .5), 'k4': (.5, 0, .5, .5), 'k3': (0, .5, .5, .5), 'ko': (.5, .5, .5, .5)},
    'plane': {'1-': (0, 0, 1, .75), '10': (0, .75, .25, .25)},
}
ROUGH = {'wheel': 0.62, 'inside': 0.75, 'skin': 0.42, 'body': 0.40, 'livery': 0.40, 'number': 0.45}

def cells(tri):  # a triangle over the edge of its picture (which goes on beside itself), cut along it: [(corners as weights of the three, whole tiles away)]
    lo = np.floor(tri.min(0) + 1e-4).astype(int); hi = np.ceil(tri.max(0) - 2e-3).astype(int)
    if (hi - lo <= 1).all(): return [(np.eye(3), lo)]
    o = []
    for a in range(lo[0], max(hi[0], lo[0] + 1)):
        for b in range(lo[1], max(hi[1], lo[1] + 1)):
            poly = [np.eye(3)[k] for k in range(3)]
            for ax, at, s in ((0, a, 1), (0, a + 1, -1), (1, b, 1), (1, b + 1, -1)):
                nxt = []
                for k in range(len(poly)):
                    p, q = poly[k], poly[(k + 1) % len(poly)]
                    dp, dq = s * ((p @ tri)[ax] - at), s * ((q @ tri)[ax] - at)
                    if dp >= -1e-6: nxt.append(p)
                    if (dp > 1e-6 and dq < -1e-6) or (dp < -1e-6 and dq > 1e-6): t = dp / (dp - dq); nxt.append(p + (q - p) * t)
                poly = nxt
                if len(poly) < 3: break
            for k in range(1, len(poly) - 1): o.append((np.stack([poly[0], poly[k], poly[k + 1]]), np.array([a, b])))
    return o

raw = b'OGRD' + struct.pack('<I', len(WHAT))
for layer, w in enumerate(WHAT):
    name = w.split('/')[1]
    b = open(f'{src}/{w}.bin', 'rb').read()
    n = struct.unpack('<I', b[:4])[0]; H = json.loads(b[4:4 + n]); at = 4 + n
    get = lambda q, t, k: np.frombuffer(b[at + q[0]:at + q[0] + q[1]], t).reshape(-1, k)
    sheet = Image.new('RGB', (N, N), (128, 128, 128)); rough = Image.new('L', (N, N), 150)
    place = SHEETS.get(name) or {k: (0, 0, 1, 1) for k in list(H['tex'])[:1]}
    box = {}
    for k, (o, l) in H['tex'].items():
        im = Image.open(io.BytesIO(b[at + o:at + o + l])).convert('RGB')
        if name == 'pickup' and k == 'skin':  # (no maker's badges)
            d = ImageDraw.Draw(im); W, h = im.size
            for x0, y0, x1, y1, c in ((.12, .88, .25, .995, None), (.77, .23, .87, .285, (0, 0, 0)), (.90, .23, .985, .285, (0, 0, 0))):
                d.rectangle([x0 * W, y0 * h, x1 * W, y1 * h], fill=c or im.getpixel((int(.30 * W), int(.80 * h))))
        x, y, ww, hh = [int(round(v * N)) for v in place[k]]
        p = PAD if len(place) > 1 else 0
        im = im.resize((ww - 2 * p, hh - 2 * p), Image.LANCZOS)
        for dx in (-1, 0, 1):                 # (it goes on past its edges, so nothing of its neighbour comes in from afar)
            for dy in (-1, 0, 1):
                t = Image.new('RGB', (ww, hh)); t.paste(im, (p + dx * im.width, p + dy * im.height))
                m = Image.new('L', (ww, hh), 0); m.paste(255, (max(0, p + dx * im.width), max(0, p + dy * im.height), max(0, min(ww, p + (dx + 1) * im.width)), max(0, min(hh, p + (dy + 1) * im.height))))
                sheet.paste(t, (x, y), m)
        rough.paste(int(255 * ROUGH.get(k, 0.55)), (x, y, x + ww, y + hh))
        box[k] = ((x + p) / N, (y + p) / N, im.width / N, im.height / N)
    a = np.dstack([np.asarray(sheet), np.asarray(rough)]).astype(np.uint8)
    open(f'{out}/ride{layer}.rgba', 'wb').write(a.tobytes())
    lods = [[g for g in H['groups'] if g.get('when') != 'open' and bool(g.get('lod')) == k] for k in (False, True)]
    raw += struct.pack('<H', len(name)) + name.encode() + struct.pack('<6f', *H['box'][0], *H['box'][1]) + struct.pack('<I', 2 if lods[1] else 1)
    for l in lods:
        if not l: continue
        rows = []
        for g in l:
            P, U = get(g['p'], np.float32, 3), get(g['uv'], np.float32, 2)
            Nn = get(g['n'], np.int8, 3).astype(np.float32); Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-6)
            I = get(g['i'], np.uint16, 3)
            kind = (1 if g.get('tex') else 0) | (2 if g['mat'] == 'paint' else 0) | (4 if g['mat'] == 'glass' else 0)
            col = g.get('c') if g['mat'] == 'solid' else (1, 1, 1)
            if g.get('over'): P = P + Nn * 0.0022 * g['over']
            for t in I:
                p, q, u = P[t], Nn[t], U[t]
                for W3, tile in (cells(u) if kind & 1 else [(np.eye(3), np.zeros(2))]):
                    uv = W3 @ u - tile
                    if kind & 1: bx = box[g['tex']]; uv = np.clip(uv, 0, 1) * (bx[2], bx[3]) + (bx[0], bx[1])
                    else: uv = uv * 0
                    rows.append(np.concatenate([W3 @ p, W3 @ q, uv, np.tile(col, (3, 1)), np.full((3, 1), kind)], 1))
        v = np.concatenate(rows).astype('<f4')
        raw += struct.pack('<I', len(v)) + v.tobytes()
    print(name, [sum(1 for _ in l) for l in lods], len(v) // 3, 'triangles in the last')
open(f'{out}/rides.raw', 'wb').write(raw)
