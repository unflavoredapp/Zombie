// What the game writes down as it runs (data/log.txt beside it), and the clock.
#pragma once
#include "types.h"
void logOpen(const char* path);
#if defined(__MINGW32__)
void logf(const char* fmt, ...) __attribute__((format(gnu_printf, 1, 2)));
#else
void logf(const char* fmt, ...) __attribute__((format(printf, 1, 2)));
#endif
double now();  // seconds, from a clock that never steps back
