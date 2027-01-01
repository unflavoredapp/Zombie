# The game, built on Windows: the same "game" step as build.sh, with the portable compiler in Documents\ForceFire-tools.
#   powershell -ExecutionPolicy Bypass -File native\build.ps1 -Out <folder> [-Obj <folder>] [-Cooked <folder>] [-Dev]
# The folder has to hold the data dlls already (gear, look, screens, textures, models, vehicles, sounds, map_*): copy them from the game. They are used as they are,
# unless -Cooked says where what goes into them lies: then those older than that are made anew (needs node; "node tools\dlls.mjs unpack <game> <folder>" fills such a folder).
param(
  [Parameter(Mandatory = $true)][string]$Out,
  [string]$Obj = "$env:USERPROFILE\Documents\ForceFire-tools\obj",
  [string]$Tools = "$env:USERPROFILE\Documents\ForceFire-tools\mingw64\bin",
  [string]$Cooked = '',
  [int]$Jobs = 4,
  [switch]$Dev
)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $here
$Out = [IO.Path]::GetFullPath($Out)
if (Test-Path "$Out\data\profile.json.live") { throw 'That is the live game folder.' }
if ($Out.TrimEnd('\') -ieq "$env:USERPROFILE\Documents\ForceFire") { throw 'Never build into the real game folder.' }
if ($Dev) { $Obj = "$Obj-dev" }
New-Item -ItemType Directory -Force $Obj, $Out | Out-Null
$env:PATH = "$Tools;$env:PATH"
$gxx = "$Tools\g++.exe"

$flags = '-std=c++20 -O2 -msse4.2 -mavx -mfma -mf16c -ffast-math -Wall -Wextra -Wno-cast-function-type -Wno-missing-field-initializers -DWIN32_LEAN_AND_MEAN -DNOMINMAX -D__USE_MINGW_ANSI_STDIO=1 -D_WIN32_WINNT=0x0A00 -DLAID_OUT'.Split(' ')
if ($Dev) { $flags += '-DDEV' }
$libs = '-ld3d11 -ldxgi -luuid -lgdi32 -lole32 -ldwmapi -lavrt -lwinmm -lshell32'.Split(' ')

# (the lists of units are build.sh's own, so that the two never differ)
$sh = Get-Content "$here\build.sh"
function Units($name) { $l = $sh | Where-Object { $_ -match "^$name=`"(.*)`"" } | Select-Object -First 1; if (-not $l) { throw "build.sh has no $name" }; $null = $l -match "^$name=`"(.*)`""; , $Matches[1].Split(' ') }
$core = Units CORE; $physics = Units PHYSICS; $engine = Units ENGINE; $match_ = Units MATCH; $game = Units GAME; $launcher = Units LAUNCHER

function ObjOf($f) { "$Obj\" + $f.Replace('/', '_') + '.o' }
function Objs($l) { $l | ForEach-Object { ObjOf $_ } }
function Compile($l) {
  $newest = (Get-ChildItem src -Recurse -Filter *.h | Measure-Object LastWriteTimeUtc -Maximum).Maximum
  $todo = [Collections.Queue]::new()
  foreach ($f in $l) { $o = ObjOf $f; if (-not (Test-Path $o) -or (Get-Item $o).LastWriteTimeUtc -lt (Get-Item "src\$f.cpp").LastWriteTimeUtc -or (Get-Item $o).LastWriteTimeUtc -lt $newest) { $todo.Enqueue($f) } }
  Write-Output "compiling $($todo.Count) of $($l.Count)"
  $run = @(); $bad = @()
  while ($todo.Count -or $run.Count) {
    while ($todo.Count -and $run.Count -lt $Jobs) {
      $f = $todo.Dequeue(); $o = ObjOf $f
      $a = $flags + "-I`"$Obj`"", '-c', "`"src/$f.cpp`"", '-o', "`"$o`""
      $p = Start-Process $gxx -ArgumentList $a -NoNewWindow -PassThru -RedirectStandardError "$o.txt" -WorkingDirectory $here
      $null = $p.Handle
      $run += [pscustomobject]@{ P = $p; F = $f; O = $o }
    }
    Start-Sleep -Milliseconds 100
    $still = @()
    foreach ($r in $run) { if (-not $r.P.HasExited) { $still += $r; continue }; if ($r.P.ExitCode) { $bad += $r.F; Remove-Item $r.O -ErrorAction SilentlyContinue; Write-Output "--- $($r.F)"; Get-Content "$($r.O).txt" } }
    $run = $still
  }
  if ($bad) { throw "did not compile: $($bad -join ', ')" }
}
function Run($exe, $a) { $ErrorActionPreference = 'Continue'; & $exe @a 2>&1 | ForEach-Object { "$_" }; if ($LASTEXITCODE) { throw "$exe failed ($LASTEXITCODE)" } }

$null = (Get-Content src\base\version.h -Raw) -match 'OG_VERSION "(.*?)"'; $v = $Matches[1]; $vc = $v.Replace('.', ',') + ',0'
function Resource($n, $says, $ico) {
  $t = "#include <windows.h>`n"
  if ($ico) { $i = $ico.Replace('\', '/'); $m = "$here\data\app.manifest".Replace('\', '/'); $t += "1 ICON `"$i`"`n1 24 `"$m`"`n" }
  $t += "VS_VERSION_INFO VERSIONINFO FILEVERSION $vc PRODUCTVERSION $vc FILEOS VOS_NT_WINDOWS32 FILETYPE VFT_APP`n{ BLOCK `"StringFileInfo`" { BLOCK `"040904b0`" { VALUE `"CompanyName`", `"Decrypt.Team`" VALUE `"FileDescription`", `"$says`" VALUE `"FileVersion`", `"$v`" VALUE `"ProductName`", `"ForceFire`" VALUE `"ProductVersion`", `"$v`" } } BLOCK `"VarFileInfo`" { VALUE `"Translation`", 0x409, 1200 } }`n"
  [IO.File]::WriteAllText("$Obj\$n.rc", $t)
  Run "$Tools\windres.exe" @("$Obj\$n.rc", '-o', "$Obj\$n.res.o")
}
function Library($n, $on, $units) { Run $gxx (@('-shared', '-s', '-Wl,--no-insert-timestamp', '-o', "$Out\$n.dll") + (Objs $units) + @("$Obj\$n.res.o", '-Wl,--export-all-symbols', "-Wl,--out-implib,$Obj\lib$n.a", "-L$Obj") + $on + $libs) }

if ($Cooked) { $env:GCC = "$Tools\gcc.exe"; Run 'node' @("$here\tools\dlls.mjs", 'all', [IO.Path]::GetFullPath($Cooked), $Out) }
foreach ($d in 'gear', 'look', 'screens', 'textures', 'models', 'vehicles', 'sounds') { if (-not (Test-Path "$Out\$d.dll")) { throw "$d.dll is not in $Out" } }
Compile ($core + $physics + $engine + $match_ + $game)
Resource core 'ForceFire core'; Resource physics 'ForceFire physics'; Resource engine 'ForceFire engine'; Resource match 'ForceFire match'
Resource game 'ForceFire' "$here\data\icon.ico"; Resource launcher 'ForceFire launcher' "$here\data\icon.ico"
Library core @() $core
Library physics @('-lcore') $physics
Library engine @('-lphysics', '-lcore') $engine
Library match @('-lphysics', '-lcore') $match_
Run $gxx (@('-s', '-mwindows', '-Wl,--no-insert-timestamp', '-o', "$Out\Game.exe") + (Objs $game) + @("$Obj\game.res.o", "-L$Obj", '-lmatch', '-lengine', '-lphysics', '-lcore') + $libs)
foreach ($f in 'libstdc++-6.dll', 'libgcc_s_seh-1.dll', 'libwinpthread-1.dll') { Copy-Item "$Tools\$f" "$Out\$f" -Force }

# the launcher knows how every other file has to be
if (-not ('FfCrc' -as [type])) {
  Add-Type -TypeDefinition @'
public static class FfCrc {
  static readonly uint[] T = Make();
  static uint[] Make() { var t = new uint[256]; for (uint i = 0; i < 256; i++) { uint v = i; for (int k = 0; k < 8; k++) v = (v & 1) != 0 ? 0xEDB88320u ^ (v >> 1) : v >> 1; t[i] = v; } return t; }
  public static uint Of(string path) { uint c = 0xFFFFFFFFu; var b = new byte[1 << 20]; using (var f = System.IO.File.OpenRead(path)) { int n; while ((n = f.Read(b, 0, b.Length)) > 0) for (int i = 0; i < n; i++) c = T[(c ^ b[i]) & 255] ^ (c >> 8); } return ~c; }
}
'@
}
$inc = "static const struct { const char* name; unsigned long long size; unsigned crc; } FILES[] = {`n"
foreach ($f in Get-ChildItem $Out -File | Where-Object { $_.Extension -eq '.dll' -or $_.Name -eq 'Game.exe' } | Sort-Object Name) { $inc += '  {{"{0}", {1}ull, 0x{2:x8}u}},' -f $f.Name, $f.Length, [FfCrc]::Of($f.FullName); $inc += "`n" }
$inc += "};`n"
if (-not (Test-Path "$Obj\files.inc") -or [IO.File]::ReadAllText("$Obj\files.inc") -cne $inc) { [IO.File]::WriteAllText("$Obj\files.inc", $inc); Remove-Item (ObjOf 'launcher/main') -ErrorAction SilentlyContinue }
Compile $launcher
Run $gxx (@('-s', '-mwindows', '-Wl,--no-insert-timestamp', '-o', "$Out\ForceFire.exe") + (Objs $launcher) + @("$Obj\launcher.res.o", "-L$Obj", '-lengine', '-lphysics', '-lcore') + $libs)
Write-Output "BUILT $v in $Out"
Get-ChildItem $Out -File | ForEach-Object { '{0,12:N0}  {1}' -f $_.Length, $_.Name }
