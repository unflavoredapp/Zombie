// The game's data lies in dlls of its own (textures.dll, map_harrow.dll, ...): each holds one pack, mapped into memory as the file is.
#pragma once
#include "../base/pack.h"
#include <vector>
bool mount(Pack& p, const char* dll);          // beside the exe; false: it is not there, or not one of ours
