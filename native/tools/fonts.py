# The lettering, out of the fonts' own files (OFL: Oswald, Michroma, Saira Semi Condensed): outlines, widths and kerning, as src/engine/ui.cpp draws them.
#   fonts.py <out> name=file.woff2 ...
import struct, sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
CHARS = [chr(c) for c in list(range(32, 127)) + list(range(160, 256))] + list('–—‘’“”•…×·€™')
def kerning(font, cmap):
    out = {}
    if 'GPOS' not in font: return out
    t = font['GPOS'].table
    want = {i for f in t.FeatureList.FeatureRecord if f.FeatureTag == 'kern' for i in f.Feature.LookupListIndex}
    name = {}
    for c, g in cmap.items(): name.setdefault(g, []).append(c)
    for i in want:
        for st in t.LookupList.Lookup[i].SubTable:
            if st.LookupType == 9: st = st.ExtSubTable
            if st.LookupType != 2: continue
            cov = st.Coverage.glyphs
            if st.Format == 1:
                for g, ps in zip(cov, st.PairSet):
                    if g not in name: continue
                    for r in ps.PairValueRecord:
                        if r.SecondGlyph in name and r.Value1:
                            for a in name[g]:
                                for b in name[r.SecondGlyph]: out.setdefault((a, b), getattr(r.Value1, 'XAdvance', 0) or 0)
            else:
                c1, c2 = st.ClassDef1.classDefs, st.ClassDef2.classDefs
                for g in cov:
                    if g not in name: continue
                    rec = st.Class1Record[c1.get(g, 0)].Class2Record
                    for h in name:
                        v = rec[c2.get(h, 0)].Value1
                        k = (getattr(v, 'XAdvance', 0) or 0) if v else 0
                        if k:
                            for a in name[g]:
                                for b in name[h]: out.setdefault((a, b), k)
    return out
def text(s): b = s.encode(); return struct.pack('<H', len(b)) + b
def main(out, *items):
    o = [b'OGFN', struct.pack('<I', len(items))]
    for it in items:
        nm, path = it.split('=')
        f = TTFont(path)
        cm, gs, hm = f.getBestCmap(), f.getGlyphSet(), f['hmtx']
        have = {ord(c): cm[ord(c)] for c in CHARS if ord(c) in cm}
        o.append(text(nm) + struct.pack('<4f', f['head'].unitsPerEm, f['hhea'].ascent, f['hhea'].descent, getattr(f['OS/2'], 'sCapHeight', 0.7 * f['head'].unitsPerEm)))
        o.append(struct.pack('<I', len(have)))
        for c, g in have.items():
            pen = DecomposingRecordingPen(gs)
            gs[g].draw(pen)
            curves, at = [], None
            start = None
            for op, a in pen.value:
                if op == 'moveTo': at = start = a[0]
                elif op == 'lineTo': curves.append((at, None, a[0])); at = a[0]
                elif op == 'qCurveTo':
                    pts = list(a)
                    if pts[-1] is None:  # (a contour with no point on it)
                        p = pts[:-1]; first = ((p[-1][0] + p[0][0]) / 2, (p[-1][1] + p[0][1]) / 2); at = start = first; pts = p + [first]
                    for i in range(len(pts) - 1):
                        e = pts[i + 1] if i == len(pts) - 2 else ((pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2)
                        curves.append((at, pts[i], e)); at = e
                elif op in ('closePath', 'endPath'):
                    if at != start: curves.append((at, None, start))
            o.append(struct.pack('<IfI', c, hm[g][0], len(curves)))
            for p, q, r in curves:
                if q is None: q = ((p[0] + r[0]) / 2, (p[1] + r[1]) / 2)
                o.append(struct.pack('<6f', *p, *q, *r))
        k = kerning(f, {c: g for c, g in have.items() if c < 256})
        o.append(struct.pack('<I', len(k)))
        for (a, b), v in sorted(k.items()): o.append(struct.pack('<IIf', a, b, v))
        print(nm, len(have), 'letters,', len(k), 'pairs')
    open(out, 'wb').write(b''.join(o))
main(*sys.argv[1:])
