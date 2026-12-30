#include "log.h"
#include "jobs.h"
#include "files.h"
#include <chrono>
#include <cstdarg>
#include <mutex>

#if defined(_WIN32)
#include <windows.h>
static std::wstring wideOf(const char* s) { int n = MultiByteToWideChar(CP_UTF8, 0, s, -1, nullptr, 0); std::wstring o((size_t)std::max(1, n), 0); MultiByteToWideChar(CP_UTF8, 0, s, -1, o.data(), n); return o; }
FILE* openFile(const char* p, const char* how) { return _wfopen(wideOf(p).c_str(), wideOf(how).c_str()); }
void eraseFile(const char* p) { DeleteFileW(wideOf(p).c_str()); }
void moveFile(const char* a, const char* b) { MoveFileExW(wideOf(a).c_str(), wideOf(b).c_str(), MOVEFILE_REPLACE_EXISTING); }
#else
FILE* openFile(const char* p, const char* how) { return std::fopen(p, how); }
void eraseFile(const char* p) { std::remove(p); }
void moveFile(const char* a, const char* b) { std::rename(a, b); }
#endif

static FILE* logTo = nullptr;
static std::mutex logLock;

double now() {
  static const auto t0 = std::chrono::steady_clock::now();
  return std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
}
void logOpen(const char* path) {
  std::lock_guard<std::mutex> l(logLock);
  if (logTo) std::fclose(logTo);
  logTo = openFile(path, "a");
}
void logf(const char* fmt, ...) {
  char line[2048];
  va_list a;
  va_start(a, fmt);
  std::vsnprintf(line, sizeof line, fmt, a);
  va_end(a);
  std::lock_guard<std::mutex> l(logLock);
  if (logTo) { std::fprintf(logTo, "%8.3f %s\n", now(), line); std::fflush(logTo); }
  std::fprintf(stderr, "%s\n", line);
}
Jobs& jobs() {
  static Jobs* j = new Jobs();  // (never taken down: a dll's threads must not be joined while it is being unloaded)
  return *j;
}
