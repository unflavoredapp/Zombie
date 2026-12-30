// What the screens are put together from: buttons, ticks, sliders, lists, lines to type in. All in the one look: deep blue plates, cyan where it counts.
#pragma once
#include "../engine/ui.h"

namespace look {
constexpr u32 PLATE = 0x0a141d, PLATE2 = 0x101f2c, LINE = 0x3b5c72, CYAN = 0x2fb2ec, BRIGHT = 0x5cc8ff, TEXT = 0xe9f1f5, DIM = 0x8ea6b4, GOLD = 0xf5c542, GREEN = 0x3fd49a, RED = 0xe0553f;
}
enum Style : u8 { S_PLAIN, S_MAIN, S_GOLD, S_RED, S_TAB, S_TABON, S_FLAT };
bool button(Box b, std::string_view text, Style s = S_PLAIN, float size = 13, bool on = true, const char* ico = nullptr);
bool iconButton(Box b, const char* ico, bool lit = false, float inset = 9);
bool tick(float x, float y, std::string_view text, bool& v, float size = 13);         // y: the middle of it
bool slider(Box b, float& v, float lo, float hi);                                      // true while it is being moved
bool choice(Box b, const std::vector<std::string>& l, int& at);                        // one of a few, side by side
bool typed(Box b, std::string& s, bool& focus, size_t most, std::string_view hint = "", bool secret = false);
void plate(Box b, float a = 0.94f, float round = 0);                                    // a panel with its rim
void header(Box b, std::string_view text, float size = 18);
float logo(Box b, Align al = LEFT_, float a = 1);                                       // the game's name as it is drawn, as large as goes in; how wide that is
struct Scroll { float at = 0, to = 0; };
void scrolled(Box b, Scroll& s, float all);                                             // begins a clipped list b high of `all`; end with ui.unclip()
void scrollBar(Box b, const Scroll& s, float all);
bool clicked(Box b);                                                                    // the mouse went down on it
bool doubled(Box b);                                                                    // ...twice
std::string upper(std::string_view s);
