# Decodes pictures to plain dots for tools/pics.cpp.   pics.py soldiers <raw dir>  |  pics.py ui <client/ui/art> <out dir>
import os, sys
from PIL import Image
if sys.argv[1] == 'soldiers':
    d = sys.argv[2]
    for k in range(3):
        im = Image.open(f'{d}/soldier{k}.jpg').convert('RGBA')
        assert im.size == (2048, 2048), im.size
        open(f'{d}/soldier{k}.rgba', 'wb').write(im.tobytes())
else:
    src, out = sys.argv[2], sys.argv[3]
    os.makedirs(out, exist_ok=True)
    lines = []
    for root, _, files in sorted(os.walk(src)):
        for f in sorted(files):
            if not f.endswith(('.jpg', '.png', '.webp')): continue
            im = Image.open(os.path.join(root, f)).convert('RGBA')
            name = os.path.relpath(os.path.join(root, f), src).rsplit('.', 1)[0].replace(os.sep, '/').replace(' ', '_')
            raw = name.replace('/', '_') + '.rgba'
            open(os.path.join(out, raw), 'wb').write(im.tobytes())
            lines.append(f'{name} {im.size[0]} {im.size[1]} {raw}')
    open(os.path.join(out, 'list.txt'), 'w').write('\n'.join(lines) + '\n')
    print(len(lines), 'pictures')
