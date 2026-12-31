// Where the game begins: its files, its log, then frames until it is closed.
#include "app.h"
#include "../base/version.h"
#include "../engine/packs.h"
#include <direct.h>

static LONG WINAPI fell(EXCEPTION_POINTERS* e) {
  HMODULE m = nullptr;
  char name[260] = "?";
  void* at = e->ExceptionRecord->ExceptionAddress;
  GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCSTR)at, &m);
  if (m) GetModuleFileNameA(m, name, 260);
  logf("fell: %08lx at %s + %llx", (unsigned long)e->ExceptionRecord->ExceptionCode, name, (unsigned long long)((char*)at - (char*)m));
  // (who called, as far as the stack still says)
  void* st[24];
  USHORT n = RtlCaptureStackBackTrace(0, 24, st, nullptr);
  for (USHORT i = 0; i < n; i++) { HMODULE q = nullptr; GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, (LPCSTR)st[i], &q); if (q) { GetModuleFileNameA(q, name, 260); const char* b = std::strrchr(name, '\\'); logf("  %s + %llx", b ? b + 1 : name, (unsigned long long)((char*)st[i] - (char*)q)); } }
  return EXCEPTION_EXECUTE_HANDLER;
}
int runGame(const Pack* assets, const Pack* maps) {
  SetUnhandledExceptionFilter(fell);
  _wmkdir(wide(besideExe("data")).c_str());
  // (the log of the last time is kept beside this one's)
  std::string log = besideExe("data\\log.txt"), old = besideExe("data\\log-last.txt");
  moveFile(log.c_str(), old.c_str());
  logOpen(log.c_str());
  settings.load(besideExe("data\\settings.json"));
  if (!app.open(assets, maps)) { logf("main: could not begin"); return 1; }
  while (app.frame()) {}
  app.close();
  logf("main: closed");
  return 0;
}
#if defined(DEV) && !defined(LAID_OUT)
// (tried out as one file: everything in one pack)
int main(int argc, char** argv) {
  static Bytes f;
  static Pack p;
  if (argc < 2 || !readFile(argv[1], f) || !p.open(f.data())) return 1;
  return runGame(&p, &p);
}
#else
int WINAPI WinMain(HINSTANCE, HINSTANCE, LPSTR, int) {
  CreateMutexW(nullptr, TRUE, GAME_WIDE L"-game");
  if (GetLastError() == ERROR_ALREADY_EXISTS) { if (HWND w = FindWindowW(GAME_WIDE, GAME_WIDE)) { ShowWindow(w, SW_SHOW); SetForegroundWindow(w); } return 0; }
  static Pack p[16];
  static const char* DLLS[] = {"gear.dll", "look.dll", "screens.dll", "textures.dll", "models.dll", "vehicles.dll", "sounds.dll"};
  static const char* PLACES[] = {"harrow", "meridian", "kestrel", "frostpeak", "pelican", "valley"};
  int n = 0;
  for (const char* d : DLLS) {
    if (!mount(p[n], d)) { MessageBoxW(nullptr, (wide(d) + L" is missing or damaged. Start " GAME_WIDE L".exe: it says which files are wrong.").c_str(), GAME_WIDE, MB_ICONERROR); return 1; }
    if (n) p[n - 1].next = &p[n];
    n++;
  }
  // (a map that is not there is not in the lists)
  int first = n;
  for (const char* m : PLACES) if (mount(p[n], ("map_" + std::string(m) + ".dll").c_str())) { if (n > first) p[n - 1].next = &p[n]; n++; }
  if (n == first) { MessageBoxW(nullptr, L"There is no map here. Start " GAME_WIDE L".exe: it says which files are wrong.", GAME_WIDE, MB_ICONERROR); return 1; }
  return runGame(&p[0], &p[first]);
}
#endif
