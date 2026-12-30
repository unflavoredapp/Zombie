#include "window.h"
#include "packs.h"
#include "../base/log.h"
#include "../base/version.h"
#include <windowsx.h>
#include <dwmapi.h>

Window window;
std::wstring wide(std::string_view s) {
  int n = MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0);
  std::wstring o((size_t)n, 0);
  MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), o.data(), n);
  return o;
}
std::string narrow(std::wstring_view s) {
  int n = WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0, nullptr, nullptr);
  std::string o((size_t)n, 0);
  WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), o.data(), n, nullptr, nullptr);
  return o;
}
std::string besideExe(const char* name) {
  wchar_t b[1024];
  DWORD n = GetModuleFileNameW(nullptr, b, 1024);
  std::wstring p(b, n);
  size_t k = p.find_last_of(L"\\/");
  return narrow(p.substr(0, k + 1)) + name;
}

bool mount(Pack& p, const char* dll) {
  HMODULE m = LoadLibraryExW(wide(besideExe(dll)).c_str(), nullptr, LOAD_LIBRARY_SEARCH_APPLICATION_DIR | LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32);
  if (!m) { logf("packs: %s is not there (%lu)", dll, GetLastError()); return false; }
  const void* at = (const void*)GetProcAddress(m, "pack");
  if (!at || !p.open(at)) { logf("packs: %s holds nothing of ours", dll); return false; }
  return true;
}

bool Window::open(const char* title, int W, int H, Mode m, int icon) {
  SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
  HINSTANCE me = GetModuleHandleW(nullptr);
  WNDCLASSEXW c{};
  c.cbSize = sizeof c;
  c.style = CS_HREDRAW | CS_VREDRAW | CS_DBLCLKS;
  c.lpfnWndProc = proc; c.hInstance = me; c.lpszClassName = GAME_WIDE;
  c.hCursor = LoadCursorA(nullptr, (LPCSTR)IDC_ARROW);
  c.hIcon = LoadIconW(me, MAKEINTRESOURCEW(icon));
  c.hbrBackground = (HBRUSH)GetStockObject(BLACK_BRUSH);
  RegisterClassExW(&c);
  // (what is asked for is told in the dots of a plain screen: more of them where each is smaller)
  HDC dc = GetDC(nullptr);
  float k = GetDeviceCaps(dc, LOGPIXELSX) / 96.0f;
  ReleaseDC(nullptr, dc);
  int sw = GetSystemMetrics(SM_CXSCREEN), sh = GetSystemMetrics(SM_CYSCREEN);
  w = std::min(sw, (int)(W * k)); h = std::min(sh, (int)(H * k));
  DWORD st = frameless ? WS_POPUP | WS_SYSMENU | WS_MINIMIZEBOX : WS_OVERLAPPEDWINDOW;
  if (fixed && !frameless) st &= ~(WS_THICKFRAME | WS_MAXIMIZEBOX);
  RECT r{0, 0, w, h};
  AdjustWindowRect(&r, st, FALSE);
  int fw = r.right - r.left, fh = r.bottom - r.top;
  wnd = CreateWindowExW(frameless ? WS_EX_APPWINDOW : 0, GAME_WIDE, wide(title).c_str(), st, std::max(0, (sw - fw) / 2), std::max(0, (sh - fh) / 2), fw, fh, nullptr, nullptr, me, this);
  if (!wnd) { logf("window: none (%lu)", GetLastError()); return false; }
  BOOL dark = TRUE;
  DwmSetWindowAttribute(wnd, 20, &dark, sizeof dark);
  RAWINPUTDEVICE d{1, 2, 0, wnd};  // the mouse itself: every move of it, none of Windows' own hurry added
  if (!RegisterRawInputDevices(&d, 1, sizeof d)) logf("window: no raw mouse");
  if (m == FULL) mode(FULL);
  ShowWindow(wnd, SW_SHOW);
  SetForegroundWindow(wnd);
  SetFocus(wnd);
  RECT in;
  GetClientRect(wnd, &in);
  w = in.right; h = in.bottom;
  front = GetForegroundWindow() == wnd;
  return true;
}
void Window::close() { hold(false); if (wnd) DestroyWindow(wnd); wnd = nullptr; }
void Window::mode(Mode m) {
  if (m == now) return;
  now = m;
  if (m == FULL) {
    GetWindowRect(wnd, &before);
    MONITORINFO i{};
    i.cbSize = sizeof i;
    GetMonitorInfoW(MonitorFromWindow(wnd, MONITOR_DEFAULTTOPRIMARY), &i);
    SetWindowLongW(wnd, GWL_STYLE, WS_POPUP | WS_VISIBLE);
    SetWindowPos(wnd, HWND_TOP, i.rcMonitor.left, i.rcMonitor.top, i.rcMonitor.right - i.rcMonitor.left, i.rcMonitor.bottom - i.rcMonitor.top, SWP_FRAMECHANGED | SWP_NOOWNERZORDER);
  } else {
    SetWindowLongW(wnd, GWL_STYLE, WS_OVERLAPPEDWINDOW | WS_VISIBLE);
    SetWindowPos(wnd, HWND_TOP, before.left, before.top, before.right - before.left, before.bottom - before.top, SWP_FRAMECHANGED | SWP_NOOWNERZORDER);
  }
}
void Window::size(int W, int H) {
  if (now == FULL) return;
  RECT r{0, 0, W, H};
  AdjustWindowRect(&r, (DWORD)GetWindowLongW(wnd, GWL_STYLE), FALSE);
  SetWindowPos(wnd, nullptr, 0, 0, r.right - r.left, r.bottom - r.top, SWP_NOMOVE | SWP_NOZORDER);
}
bool Window::pump() {
  dx = dy = wheel = 0;
  resized = false;
  pressed.clear(); typed.clear();
  MSG m;
  while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) {
    if (m.message == WM_QUIT) quit = true;
    TranslateMessage(&m);
    DispatchMessageW(&m);
  }
  return !quit;
}
void Window::hold(bool on) {
  if (on == held) return;
  held = on;
  if (on) grab();
  else { ClipCursor(nullptr); if (inside) { POINT p{w / 2, h / 2}; ClientToScreen(wnd, &p); SetCursorPos(p.x, p.y); mx = w / 2; my = h / 2; } }
  if (inside) SetCursor(on ? nullptr : LoadCursorA(nullptr, (LPCSTR)IDC_ARROW));
}
void Window::grab() {
  if (!front || !wnd) return;
  RECT r;
  GetClientRect(wnd, &r);
  POINT a{r.left, r.top}, b{r.right, r.bottom};
  ClientToScreen(wnd, &a); ClientToScreen(wnd, &b);
  RECT s{a.x, a.y, b.x, b.y};
  ClipCursor(&s);
  SetCursorPos((a.x + b.x) / 2, (a.y + b.y) / 2);
  SetCursor(nullptr);
}
// somebody else has the keyboard now: nothing stays held down
void Window::lose() { std::memset(down, 0, sizeof down); ClipCursor(nullptr); }
void Window::key(int k, bool d) {
  if (k <= 0 || k >= K_COUNT) return;
  if (d && !down[k]) pressed.push_back((u16)k);
  down[k] = d;
}
int Window::refresh() const {
  MONITORINFOEXW i{};
  i.cbSize = sizeof i;
  DEVMODEW d{};
  d.dmSize = sizeof d;
  if (GetMonitorInfoW(MonitorFromWindow(wnd, MONITOR_DEFAULTTOPRIMARY), (MONITORINFO*)&i) && EnumDisplaySettingsW(i.szDevice, ENUM_CURRENT_SETTINGS, &d) && d.dmDisplayFrequency > 1) return (int)d.dmDisplayFrequency;
  return 60;
}
LRESULT CALLBACK Window::proc(HWND h, UINT m, WPARAM a, LPARAM b) {
  if (m == WM_NCCREATE) SetWindowLongPtrW(h, GWLP_USERDATA, (LONG_PTR)((CREATESTRUCTW*)b)->lpCreateParams);
  Window* w = (Window*)GetWindowLongPtrW(h, GWLP_USERDATA);
  if (w && !w->wnd) w->wnd = h;
  return w ? w->on(m, a, b) : DefWindowProcW(h, m, a, b);
}
LRESULT Window::on(UINT m, WPARAM a, LPARAM b) {
  switch (m) {
    case WM_CLOSE: quit = true; return 0;
    case WM_DESTROY: return 0;
    case WM_ERASEBKGND: return 1;
    case WM_SIZE:
      if (a != SIZE_MINIMIZED && LOWORD(b) > 0 && HIWORD(b) > 0) { int W = LOWORD(b), H = HIWORD(b); if (W != w || H != h) { w = W; h = H; resized = true; } if (held) grab(); }
      return 0;
    case WM_GETMINMAXINFO: ((MINMAXINFO*)b)->ptMinTrackSize = {900, 520}; return 0;
    case WM_ACTIVATE:
      front = LOWORD(a) != WA_INACTIVE;
      if (!front) lose(); else if (held) grab();
      return 0;
    case WM_KILLFOCUS: lose(); return 0;
    case WM_SYSCOMMAND: if ((a & 0xfff0) == SC_KEYMENU) return 0; break;       // (alt alone opens nothing)
    case WM_NCHITTEST:
      if (frameless) { POINT p{GET_X_LPARAM(b), GET_Y_LPARAM(b)}; ScreenToClient(wnd, &p); if (p.y >= 0 && p.y < barHeight && !(onBar && onBar(p.x, p.y))) return HTCAPTION; return HTCLIENT; }
      break;
    case WM_SETCURSOR: if (LOWORD(b) == HTCLIENT) { SetCursor(held ? nullptr : LoadCursorA(nullptr, (LPCSTR)IDC_ARROW)); return TRUE; } break;
    case WM_INPUT: {
      UINT n = 0;
      GetRawInputData((HRAWINPUT)b, RID_INPUT, nullptr, &n, sizeof(RAWINPUTHEADER));
      if (n > raw.size()) raw.resize(n);
      if (GetRawInputData((HRAWINPUT)b, RID_INPUT, raw.data(), &n, sizeof(RAWINPUTHEADER)) == n) {
        const RAWINPUT& r = *(const RAWINPUT*)raw.data();
        if (r.header.dwType == RIM_TYPEMOUSE && held && front) {
          if (r.data.mouse.usFlags & MOUSE_MOVE_ABSOLUTE) {  // (a remote screen, a tablet)
            static LONG lx = -1, ly = -1;
            LONG x = MulDiv(r.data.mouse.lLastX, GetSystemMetrics(SM_CXVIRTUALSCREEN), 65535), y = MulDiv(r.data.mouse.lLastY, GetSystemMetrics(SM_CYVIRTUALSCREEN), 65535);
            if (lx >= 0 && std::abs(x - lx) < 400 && std::abs(y - ly) < 400) { dx += (float)(x - lx); dy += (float)(y - ly); }
            lx = x; ly = y;
          } else { dx += (float)r.data.mouse.lLastX; dy += (float)r.data.mouse.lLastY; }
        }
      }
      break;
    }
    case WM_MOUSEMOVE: mx = GET_X_LPARAM(b); my = GET_Y_LPARAM(b); inside = true; return 0;
    case WM_LBUTTONDOWN: case WM_LBUTTONDBLCLK: SetCapture(wnd); mx = GET_X_LPARAM(b); my = GET_Y_LPARAM(b); key(K_MOUSE1, true); return 0;
    case WM_LBUTTONUP: ReleaseCapture(); mx = GET_X_LPARAM(b); my = GET_Y_LPARAM(b); key(K_MOUSE1, false); return 0;
    case WM_RBUTTONDOWN: case WM_RBUTTONDBLCLK: key(K_MOUSE2, true); return 0;
    case WM_RBUTTONUP: key(K_MOUSE2, false); return 0;
    case WM_MBUTTONDOWN: case WM_MBUTTONDBLCLK: key(K_MOUSE3, true); return 0;
    case WM_MBUTTONUP: key(K_MOUSE3, false); return 0;
    case WM_XBUTTONDOWN: case WM_XBUTTONDBLCLK: key(GET_XBUTTON_WPARAM(a) == XBUTTON1 ? K_MOUSE4 : K_MOUSE5, true); return TRUE;
    case WM_XBUTTONUP: key(GET_XBUTTON_WPARAM(a) == XBUTTON1 ? K_MOUSE4 : K_MOUSE5, false); return TRUE;
    case WM_MOUSEWHEEL: { float n = GET_WHEEL_DELTA_WPARAM(a) / 120.0f; wheel += n; int k = n > 0 ? K_WHEELUP : K_WHEELDOWN; for (int i = 0; i < std::max(1, (int)std::fabs(n)); i++) pressed.push_back((u16)k); return 0; }
    case WM_KEYDOWN: case WM_SYSKEYDOWN: case WM_KEYUP: case WM_SYSKEYUP: {
      bool d = m == WM_KEYDOWN || m == WM_SYSKEYDOWN;
      int k = (int)a, code = (b >> 16) & 255;
      bool ext = b & (1 << 24);
      if (k == VK_SHIFT) k = (int)MapVirtualKeyW(code, MAPVK_VSC_TO_VK_EX);
      else if (k == VK_CONTROL) k = ext ? VK_RCONTROL : VK_LCONTROL;
      else if (k == VK_MENU) k = ext ? VK_RMENU : VK_LMENU;
      key(k, d);
      if (d && k == VK_F4 && (b & (1 << 29))) quit = true;
      if (m == WM_SYSKEYDOWN || m == WM_SYSKEYUP) return 0;
      return 0;
    }
    case WM_CHAR: {
      wchar_t c = (wchar_t)a;
      if (c >= 0xD800 && c < 0xDC00) { high = c; return 0; }
      if (c >= 32 && c != 127) { std::wstring s; if (high) s += high; s += c; typed += narrow(s); }
      high = 0;
      return 0;
    }
    default: break;
  }
  return DefWindowProcW(wnd, m, a, b);
}
std::string keyName(int k) {
  if (k <= 0) return "-";
  if (k >= 256) { static const char* M[] = {"Mouse 1", "Mouse 2", "Mouse 3", "Mouse 4", "Mouse 5", "Wheel up", "Wheel down"}; return k - 256 < 7 ? M[k - 256] : "?"; }
  switch (k) {
    case VK_LSHIFT: return "Shift"; case VK_RSHIFT: return "Right Shift"; case VK_LCONTROL: return "Ctrl"; case VK_RCONTROL: return "Right Ctrl"; case VK_LMENU: return "Alt"; case VK_RMENU: return "Right Alt";
    case VK_SPACE: return "Space"; case VK_TAB: return "Tab"; case VK_RETURN: return "Enter"; case VK_ESCAPE: return "Esc"; case VK_BACK: return "Backspace"; case VK_UP: return "Up"; case VK_DOWN: return "Down"; case VK_LEFT: return "Left"; case VK_RIGHT: return "Right";
    case VK_CAPITAL: return "Caps Lock"; case VK_DELETE: return "Delete"; case VK_INSERT: return "Insert"; case VK_HOME: return "Home"; case VK_END: return "End"; case VK_PRIOR: return "Page Up"; case VK_NEXT: return "Page Down"; case VK_ADD: return "Num +"; case VK_SUBTRACT: return "Num -"; case VK_OEM_PLUS: return "+"; case VK_OEM_MINUS: return "-";
  }
  if (k >= VK_F1 && k <= VK_F24) return "F" + std::to_string(k - VK_F1 + 1);
  if (k >= VK_NUMPAD0 && k <= VK_NUMPAD9) return "Num " + std::to_string(k - VK_NUMPAD0);
  UINT c = MapVirtualKeyW((UINT)k, MAPVK_VK_TO_CHAR) & 0x7fff;
  if (c > 32 && c < 0x7f0) { wchar_t w[2] = {(wchar_t)c, 0}; return narrow(w); }
  return "Key " + std::to_string(k);
}
