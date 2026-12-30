// The window: what the player does with mouse and keys, and how large it is.
#pragma once
#include "../base/types.h"
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#undef near
#undef far
#undef FAR
#undef NEAR
#define FAR
#define NEAR

// a key: the letters and signs as Windows counts them (VK_...), and the mouse's own buttons past those
enum Key : u16 { K_NONE = 0, K_MOUSE1 = 256, K_MOUSE2, K_MOUSE3, K_MOUSE4, K_MOUSE5, K_WHEELUP, K_WHEELDOWN, K_COUNT };

class Window {
 public:
  enum Mode { WINDOWED, FULL };                       // (full: over the whole screen, without a frame - no change of its resolution, no waiting on alt-tab)
  bool open(const char* title, int w, int h, Mode m, int icon = 1);
  void close();
  bool pump();                                         // what has happened since the last time; false: it is to close
  void mode(Mode m);
  void size(int w, int h);                             // of a window that is not full
  HWND wnd = nullptr;
  int w = 0, h = 0;                                    // of its inside
  bool resized = false, front = true, quit = false;
  Mode now = WINDOWED;
  bool frameless = false, fixed = false;               // (the launcher: its own bar to drag it by, one size)
  int barHeight = 0;                                   // ...dots from its top that drag it
  std::function<bool(int x, int y)> onBar;             // ...but not here (its buttons)

  // ---- the mouse: held, it only turns the head; let go, it is an arrow
  void hold(bool on);
  bool held = false;
  float dx = 0, dy = 0, wheel = 0;                     // since the last time
  int mx = 0, my = 0;
  // ---- the keys
  bool down[K_COUNT] = {};
  std::vector<u16> pressed;                            // since the last time, in their order
  std::string typed;                                   // letters
  bool was(int k) const { for (u16 q : pressed) if (q == k) return true; return false; }
  int refresh() const;                                 // how often its screen is drawn a second

 private:
  static LRESULT CALLBACK proc(HWND, UINT, WPARAM, LPARAM);
  LRESULT on(UINT, WPARAM, LPARAM);
  void key(int k, bool d);
  void lose();
  void grab();
  RECT before{};
  wchar_t high = 0;
  bool inside = false;
  std::vector<u8> raw;
};
extern Window window;
std::string keyName(int k);        // as it is written on it
std::wstring wide(std::string_view s);
std::string narrow(std::wstring_view s);
std::string besideExe(const char* name);  // a file in the game's own folder
