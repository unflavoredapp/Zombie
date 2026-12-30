// Where the game begins: its files, its log, then frames until it is closed.
#include "app.h"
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
  std::remove(old.c_str());
  std::rename(log.c_str(), old.c_str());
  logOpen(log.c_str());
  settings.load(besideExe("data\\settings.json"));
  if (!app.open(assets, maps)) { logf("main: could not begin"); return 1; }
  while (app.frame()) {}
  app.close();
  logf("main: closed");
  return 0;
}
#if defined(DEV)
int main(int argc, char** argv) {
  static Bytes f;
  static Pack p;
  if (argc < 2 || !readFile(argv[1], f) || !p.open(f.data())) return 1;
  return runGame(&p, &p);
}
#endif
