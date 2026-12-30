#!/usr/bin/env python3
"""Lays files out as one pack (native/src/base/pack.h).   pack.py <out> name=file ...   (or a bare file: its own name)"""
import os, struct, sys

def h64(s):
    h = 14695981039346656037
    for b in s.encode():
        h = ((h ^ b) * 1099511628211) & 0xFFFFFFFFFFFFFFFF
    return h

items = []
for a in sys.argv[2:]:
    name, _, path = a.partition('=')
    if not path: path, name = name, os.path.basename(name)
    items.append((h64(name), name, path))
items.sort()
assert len({i[0] for i in items}) == len(items)
names = b''
at = []
for _, n, _ in items:
    at.append(len(names)); names += n.encode() + b'\0'
head = 8 + 32 * len(items)
off = (head + len(names) + 63) // 64 * 64
rows, blobs = b'', []
for (h, n, p), k in zip(items, at):
    size = os.path.getsize(p)
    rows += struct.pack('<QQQII', h, off, size, head + k, 0)
    blobs.append((off, p)); off = (off + size + 63) // 64 * 64
with open(sys.argv[1], 'wb') as f:
    f.write(b'OGPK' + struct.pack('<I', len(items)) + rows + names)
    for o, p in blobs:
        f.write(b'\0' * (o - f.tell()))
        f.write(open(p, 'rb').read())
    f.write(b'\0' * (off - f.tell()))
print(sys.argv[1], len(items), 'things', round(off / 1e6, 1), 'MB')
