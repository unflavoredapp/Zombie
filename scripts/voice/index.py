# shared/voxindex.js out of what make.py has written beside the packs
import json, sys
n = int(sys.argv[1])
L = [json.load(open('/tmp/tts/idx_%d.json' % i)) for i in range(n)]
open('shared/voxindex.js', 'w').write('// Made by scripts/voice/index.py. VOX[voice][clip]: where it begins in the pack, its bytes, how long it lasts (s)\nexport const VOX = [\n' + ''.join('  %s,\n' % json.dumps(l, separators=(',', ':')) for l in L) + '];\n')
