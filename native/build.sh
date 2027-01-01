#!/bin/bash
# The game, built on Linux for Windows: exes and dlls in one folder, nothing else.
#   native/build.sh game <out> [dev]    what has changed of the code, and what is worked out already ($OG_COOKED) laid out as dlls
#   native/build.sh maps|models|pictures|sounds|shaders    works out the data again (from the old game's sources: node, python3, wine)
# It wants mingw-w64 (posix threads), node, python3 with numpy, Pillow and fonttools, and wine for the shaders.
set -e
here=$(cd "$(dirname "$0")" && pwd); cd "$here"
OBJ=${OG_OBJ:-/tmp/og-obj}; COOKED=${OG_COOKED:-/tmp/cooked}
T=x86_64-w64-mingw32; CXX=$T-g++-posix
FLAGS="-std=c++20 -O2 -msse4.2 -mavx -mfma -mf16c -ffast-math -Wall -Wextra -Wno-cast-function-type -Wno-missing-field-initializers -DWIN32_LEAN_AND_MEAN -DNOMINMAX -D__USE_MINGW_ANSI_STDIO=1 -D_WIN32_WINNT=0x0A00 -DLAID_OUT"
CORE="base/base world/map world/materials world/surfaces world/plants"
PHYSICS="phys/shape phys/phys phys/breaking phys/bodies phys/belts phys/flood phys/mesh"
ENGINE="engine/gpu engine/render engine/land engine/meshes engine/models engine/fx engine/ui engine/window engine/sound screens/parts game/settings"
MATCH="match/guns match/nav match/move match/shoot match/match match/bots match/chat match/war match/craft match/crafts match/drive match/crews match/roads match/charges"
GAME="game/armory game/arms game/bodies game/profile game/career game/people game/social game/banter game/deeds game/talk game/crowd game/clans game/garage game/stage game/storm game/wild game/flights game/reef game/yard game/show game/play game/gallery game/hud game/hud_war game/hud_board game/hud_corners game/hud_craft game/hud_dials game/app game/main screens/screens screens/front screens/lobby screens/self screens/people screens/clan screens/shop screens/gm"
LAUNCHER="launcher/main"
MAPS="valley harrow meridian kestrel frostpeak pelican"

compile() {  # those older than their source or any header
  local newest=$(find src -name '*.h' -printf '%T@\n' | sort -n | tail -1) f o list=
  for f in "$@"; do o=$OBJ/${f//\//_}.o; if [ ! -f $o ] || [ src/$f.cpp -nt $o ] || [ $(stat -c %Y $o) -lt ${newest%.*} ]; then list="$list $f"; fi; done
  [ -z "$list" ] || printf '%s\n' $list | xargs -P "$(nproc)" -I{} sh -c 'o='$OBJ'/$(echo {} | tr / _).o; '"$CXX $FLAGS $MORE"' -I'$OBJ' -c src/{}.cpp -o $o || { rm -f $o; exit 255; }'
}
objs() { local f; for f in "$@"; do echo $OBJ/${f//\//_}.o; done; }
library() {  # name, what it stands on, its units
  local n=$1 on=$2; shift 2
  $CXX -shared -s -Wl,--no-insert-timestamp -o "$OUT/$n.dll" $(objs "$@") $OBJ/$n.res.o -Wl,--export-all-symbols -Wl,--out-implib,$OBJ/lib$n.a -L$OBJ $on $LIBS
}
resource() {  # file's name, what it says it is, its picture
  cat > $OBJ/$1.rc <<RC
#include <windows.h>
$([ -n "$3" ] && echo "1 ICON \"$3\"")
$([ -n "$3" ] && echo "1 24 \"$here/data/app.manifest\"")
VS_VERSION_INFO VERSIONINFO FILEVERSION $VC PRODUCTVERSION $VC FILEOS VOS_NT_WINDOWS32 FILETYPE VFT_APP
{ BLOCK "StringFileInfo" { BLOCK "040904b0" { VALUE "CompanyName", "Decrypt.Team" VALUE "FileDescription", "$2" VALUE "FileVersion", "$V" VALUE "ProductName", "ForceFire" VALUE "ProductVersion", "$V" } } BLOCK "VarFileInfo" { VALUE "Translation", 0x409, 1200 } }
RC
  $T-windres $OBJ/$1.rc -o $OBJ/$1.res.o
}
data() {  # name, the things in it: one pack, as a dll that is nothing but that
  local n=$1 k all; shift
  all="$here/tools/pack.py"
  for k in "$@"; do all="$all ${k#*=}"; done
  local old=; for k in $all; do [ "$k" -nt "$OUT/$n.dll" ] && old=1; done
  [ -f "$OUT/$n.dll" ] && [ -z "$old" ] && return 0
  python3 tools/pack.py $OBJ/$n.pak "$@" > /dev/null
  printf '.section .rdata,"dr"\n.globl pack\n.balign 64\npack:\n.incbin "%s"\n.section .drectve\n.ascii " -export:pack,data"\n' $OBJ/$n.pak > $OBJ/$n.s
  $T-gcc-posix -c $OBJ/$n.s -o $OBJ/$n.o
  $T-gcc-posix -shared -nostdlib -s -Wl,--no-insert-timestamp -Wl,-e,0 -o "$OUT/$n.dll" $OBJ/$n.o
  rm -f $OBJ/$n.pak $OBJ/$n.o
}

case "$1" in
game)
  OUT=$2; MORE=; [ "$3" = dev ] && MORE=-DDEV
  [ -n "$OUT" ] || { echo "build.sh game <out>"; exit 1; }
  mkdir -p $OBJ "$OUT"
  V=$(sed -n 's/.*OG_VERSION "\(.*\)".*/\1/p' src/base/version.h); VC=$(echo $V | tr . ,),0
  LIBS="-ld3d11 -ldxgi -luuid -lgdi32 -lole32 -ldwmapi -lavrt -lwinmm -lshell32"
  C=$COOKED
  # (what changes often lies apart from what is large)
  data gear news.json=data/news.json tips.json=data/tips.json $C/shaders.bin $C/words.json $C/tints.bin $C/kit.bin $C/kit.tex $C/badges.tex
  data look $C/burst.tex $C/puff.tex $C/more.tex $C/plants.tex
  data screens $C/fonts.bin $C/ui.pics
  data textures $C/surfaces.tex $C/guns.tex $C/soldiers.tex $C/fx.tex $C/tints.bin
  data models $C/models.bin $C/arms.bin $C/bodies.bin $C/rides.bin $C/rides.tex
  data vehicles $C/craft.bin $C/craft.tex
  data sounds $C/sounds.bin
  for m in $MAPS; do [ -f $C/$m.map ] && data map_$m $C/$m.map $C/$m.sky $(ls $C/$m.rooms 2>/dev/null); done
  compile $CORE $PHYSICS $ENGINE $MATCH $GAME
  for n in core:"ForceFire core" physics:"ForceFire physics" engine:"ForceFire engine" match:"ForceFire match"; do resource ${n%%:*} "${n#*:}"; done
  resource game ForceFire "$here/data/icon.ico"; resource launcher "ForceFire launcher" "$here/data/icon.ico"
  library core "" $CORE
  library physics "-lcore" $PHYSICS
  library engine "-lphysics -lcore" $ENGINE
  library match "-lphysics -lcore" $MATCH
  $CXX -s -mwindows -Wl,--no-insert-timestamp -o "$OUT/Game.exe" $(objs $GAME) $OBJ/game.res.o -L$OBJ -lmatch -lengine -lphysics -lcore $LIBS
  for f in $(dirname $($CXX -print-file-name=libstdc++-6.dll))/libstdc++-6.dll $(dirname $($CXX -print-file-name=libstdc++-6.dll))/libgcc_s_seh-1.dll /usr/$T/lib/libwinpthread-1.dll; do [ -f "$OUT/$(basename $f)" ] || $T-strip -o "$OUT/$(basename $f)" $f; done   # (stripping marks them with the time: once is enough)
  # the launcher knows how every other file has to be
  python3 - "$OUT" > $OBJ/files.new <<'PY'
import os, sys, zlib
print('static const struct { const char* name; unsigned long long size; unsigned crc; } FILES[] = {')
for n in sorted(os.listdir(sys.argv[1])):
    if n.endswith('.dll') or n == 'Game.exe':
        c = 0
        with open(os.path.join(sys.argv[1], n), 'rb') as f:
            while b := f.read(1 << 22): c = zlib.crc32(b, c)
        print('  {"%s", %dull, 0x%08xu},' % (n, os.path.getsize(os.path.join(sys.argv[1], n)), c))
print('};')
PY
  cmp -s $OBJ/files.new $OBJ/files.inc || { cp $OBJ/files.new $OBJ/files.inc; rm -f $OBJ/launcher_main.o; }
  compile $LAUNCHER
  $CXX -s -mwindows -Wl,--no-insert-timestamp -o "$OUT/ForceFire.exe" $(objs $LAUNCHER) $OBJ/launcher.res.o -L$OBJ -lengine -lphysics -lcore $LIBS
  du -sh "$OUT" | cut -f1; ls -la "$OUT" | awk 'NR>3{print $5, $9}'
  ;;
*) sed -n '2,6p' "$0"; exit 1 ;;
esac
