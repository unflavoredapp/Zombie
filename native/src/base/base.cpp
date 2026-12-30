#include "log.h"
#include "jobs.h"
#include "files.h"
#include <chrono>
#include <cstdarg>
#include <mutex>

static FILE* logTo = nullptr;
static std::mutex logLock;

double now() {
  static const auto t0 = std::chrono::steady_clock::now();
  return std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
}
void logOpen(const char* path) {
  std::lock_guard<std::mutex> l(logLock);
  if (logTo) std::fclose(logTo);
  logTo = std::fopen(path, "a");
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
