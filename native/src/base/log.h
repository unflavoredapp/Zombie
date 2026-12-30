// What the game writes down as it runs (data/log.txt beside it), and the clock.
#pragma once
#include "types.h"
void logOpen(const char* path);
void logf(const char* fmt, ...) __attribute__((format(printf, 1, 2)));
double now();  // seconds, from a clock that never steps back
