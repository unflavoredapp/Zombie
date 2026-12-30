#include "materials.h"
#include <unordered_map>

const StuffDef& stuffDef(Stuff s) {
  static const StuffDef D[(int)Stuff::COUNT] = {
      {"brick", 1800, 260, 0.55f, 1.2f, 0.34f, 0xb08468},  {"plaster", 1500, 200, 0.5f, 1.2f, 0.36f, 0xd8cdb8}, {"concrete", 2400, 700, 1.2f, 2.9f, 0.5f, 0xb4b0a6},
      {"stone", 2400, 520, 1.1f, 2.9f, 0.42f, 0xc4b9a4},   {"tile", 2100, 420, 0.8f, 2.2f, 0.4f, 0xd6cfc2},     {"wood", 600, 480, 0.4f, 1.9f, 0.5f, 0x9a7d5a},
      {"metal", 3200, 2600, 1.6f, 4.2f, 0.9f, 0x807a74},   {"tin", 900, 900, 0.45f, 1.4f, 0.8f, 0x8c8a86},      {"glass", 2500, 60, 0.05f, 0.5f, 0.16f, 0xdfe8ea},
      {"earth", 1700, 90, 9, 9, 0.5f, 0x9a7f5c},           {"sand", 1600, 60, 9, 9, 0.4f, 0xc7ab7c},            {"snow", 420, 60, 0.8f, 3, 0.45f, 0xf0f5fa},
      {"ice", 900, 160, 0.7f, 2.5f, 0.4f, 0xcfe4ee},       {"rock", 2600, 900, 4, 6, 0.7f, 0x8f877c},           {"cloth", 300, 200, 0.3f, 0.9f, 0.5f, 0x9a948a},
      {"rubber", 1100, 300, 0.5f, 1.4f, 0.4f, 0x2a2826},   {"leaf", 200, 120, 0.2f, 0.4f, 0.4f, 0x5c6b34},      {"paper", 400, 120, 0.2f, 0.7f, 0.3f, 0xb59a70},
      {"flesh", 1000, 100, 1, 1, 0.4f, 0x7a2018}};
  return D[(int)s];
}

#define M(...) {__VA_ARGS__}
static const MatDef DEFS[] = {
    // name, surface, colour, rough, metal, bump, glow, scale, stuff, flags
    {"plain", "plain", 0x9a9a9a, 1, 0, 1, 0, 1, Stuff::CONCRETE, 0},
    // ---- walls
    {"brick", "brick", 0, 1, 0, 1, 0, 1, Stuff::BRICK, 0},
    {"town_brick", "brick_sand", 0xa58f7a, 1, 0, 1, 0, 1, Stuff::BRICK, 0},
    {"concrete", "concrete", 0, 1, 0, 1, 0, 1, Stuff::CONCRETE, 0},
    {"concrete_pale", "concrete", 0xc6c1b4, 1, 0, 1, 0, 1, Stuff::CONCRETE, 0},
    {"hall_block", "blockwork", 0xc9cdca, 1, 0, 1, 0, 1, Stuff::CONCRETE, 0},
    {"plaster", "plaster", 0, 1, 0, 1, 0, 1, Stuff::PLASTER, MF_TINTED},
    {"plaster_a", "plaster_worn", 0xb9b8ac, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"plaster_b", "plaster_worn", 0xa39d7c, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"ceil_plain", "plaster", 0xc9c3b5, 1, 0, 0.7f, 0, 1, Stuff::PLASTER, 0},
    {"lime_cream", "plaster_worn", 0xe2d8bf, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"lime_ochre", "plaster_worn", 0xcfa566, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"lime_rose", "plaster_worn", 0xcf9680, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"lime_sand", "plaster_worn", 0xd6bf94, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"lime_blue", "plaster_worn", 0xa3b9c4, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"town_sand", "plaster_worn", 0xcdb793, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"town_clay", "plaster_worn", 0xb3947a, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"town_pale", "plaster_worn", 0xd8ccb6, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"town_ochre", "plaster_worn", 0xb8965f, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"hall_white", "wallpaint", 0xe6e3dc, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"hall_rose", "wallpaint", 0x6d2f39, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"hall_teal", "wallpaint", 0x2c6a6e, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"hall_blue", "wallpaint", 0x1d4c80, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"hall_red", "wallpaint", 0xa52d20, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"hall_green2", "wallpaint", 0x9cb5a0, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"lab_white", "metal", 0xdfe4e7, 0.9f, 0, 1, 0, 1, Stuff::TIN, 0},
    {"radome", "plain", 0xd3d9de, 0.8f, 0, 1, 0, 2, Stuff::PLASTER, 0},
    {"stone", "cobble", 0x9b9184, 1, 0, 1, 0, 1, Stuff::STONE, 0},
    {"stone_rough", "rock", 0x8c8882, 1, 0, 1, 0, 1, Stuff::STONE, 0},
    {"gravestone", "stone", 0xaaa698, 1, 0, 1, 0, 1, Stuff::STONE, 0},
    {"step", "stone", 0xc6bba6, 1, 0, 1, 0, 1, Stuff::STONE, 0},
    {"flag", "stone", 0xb7ab96, 1, 0, 1, 0, 1, Stuff::STONE, 0},
    {"cobble", "cobble", 0, 1, 0, 1, 0, 1, Stuff::STONE, 0},
    {"town_roof", "plaster", 0xb9a384, 1, 0, 1, 0, 1, Stuff::CONCRETE, 0},
    {"pot", "plaster", 0xa55c3f, 1, 0, 0.5f, 0, 0.3f, Stuff::TILE, 0},
    {"rubble", "rock", 0x9d968c, 1, 0, 1, 0, 0.5f, Stuff::STONE, 0},
    // ---- ground
    {"dirt", "dirt", 0, 1, 0, 1, 0, 1, Stuff::EARTH, 0},
    {"earth", "dirt", 0x6e5c46, 1, 0, 1, 0, 1, Stuff::EARTH, 0},
    {"ash", "dirt", 0x5c5853, 1, 0, 1, 0, 0.6f, Stuff::EARTH, 0},
    {"town_earth", "dirt", 0x9f8a6c, 1, 0, 1, 0, 1, Stuff::EARTH, 0},
    {"town_track", "road", 0xa8947a, 1, 0, 1, 0, 1, Stuff::EARTH, 0},
    {"town_road", "road", 0xb3a288, 1, 0, 1, 0, 1, Stuff::EARTH, 0},
    {"tarmac", "asphalt", 0, 1, 0, 1, 0, 1, Stuff::CONCRETE, 0},
    {"gravel", "gravel", 0, 1, 0, 1, 0, 1, Stuff::EARTH, 0},
    {"hall_lawn", "grass", 0x5c7a35, 1, 0, 1, 0, 1, Stuff::EARTH, 0},
    {"grass_ground", "grass", 0, 1, 0, 1, 0, 1, Stuff::EARTH, 0},
    {"sand_ground", "sand", 0, 1, 0, 1, 0, 1, Stuff::SAND, 0},
    {"rock_ground", "rock", 0, 1, 0, 1, 0, 1, Stuff::ROCK, 0},
    {"snow", "snow", 0, 1, 0, 1, 0, 1, Stuff::SNOW, 0},
    {"snow_track", "snow_track", 0, 1, 0, 1, 0, 1, Stuff::SNOW, 0},
    {"ice", "ice", 0, 1, 0, 1, 0, 1, Stuff::ICE, 0},
    {"frost_rock", "slate", 0, 1, 0, 1, 0, 1, Stuff::ROCK, 0},
    {"cave_rock", "rock", 0x857d72, 1, 0, 1, 0, 1, Stuff::ROCK, 0},
    {"hazard", "roadpaint", 0xc49a34, 1, 0, 1, 0, 1, Stuff::CONCRETE, 0},
    {"puddle", "plain", 0x20262a, 0.1f, 0, 0, 0, 1, Stuff::EARTH, 0},
    {"water_dark", "plain", 0x0c1214, 0.12f, 0, 0, 0, 1, Stuff::EARTH, 0},
    // ---- floors and ceilings
    {"hall_tile", "porcelain", 0, 1, 0, 1, 0, 1, Stuff::TILE, 0},
    {"tile_lobby", "tiles", 0, 1, 0, 1, 0, 1, Stuff::TILE, 0},
    {"hall_lino", "terrazzo", 0, 1, 0, 1, 0, 1, Stuff::TILE, 0},
    {"lino", "terrazzo", 0, 1, 0, 1, 0, 1, Stuff::TILE, MF_TINTED},
    {"hall_parquet", "parquet", 0, 1, 0, 1, 0, 1, Stuff::WOOD, 0},
    {"parquet", "parquet", 0, 1, 0, 1, 0, 1, Stuff::WOOD, 0},
    {"hall_green", "carpet", 0x2f5a49, 1, 0, 1, 0, 1, Stuff::CLOTH, 0},
    {"hall_grey", "carpet", 0x6b7074, 1, 0, 1, 0, 1, Stuff::CLOTH, 0},
    {"carpet", "carpet", 0x4a5266, 1, 0, 1, 0, 1, Stuff::CLOTH, 0},
    {"carpet_office", "carpet", 0x48555f, 1, 0, 1, 0, 1, Stuff::CLOTH, 0},
    {"carpet_desks", "carpet", 0x5a5348, 1, 0, 1, 0, 1, Stuff::CLOTH, 0},
    {"hall_ceil", "acoustic", 0, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"ceil_tile", "ceiling", 0, 1, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"ceiling", "ceiling", 0, 1, 0, 1, 0, 1, Stuff::PLASTER, MF_TINTED},
    // ---- timber
    {"planks", "planks", 0, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"dockwood", "planks", 0x7b6a55, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"floorboards", "floorboards", 0, 1, 0, 1, 0, 1, Stuff::WOOD, MF_TINTED | MF_GRAIN},
    {"logwall", "bark", 0x7a644c, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"barn", "planks", 0x7d3b30, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"clapboard", "clapboard", 0xcfccc0, 1, 0, 1, 0, 1, Stuff::WOOD, 0},
    {"wood", "wood", 0xb39470, 1, 0, 1, 0, 1, Stuff::WOOD, MF_TINTED | MF_GRAIN},
    {"woodend", "wood", 0xb08c62, 1, 0, 1, 0, 0.3f, Stuff::WOOD, 0},
    {"bark", "bark", 0, 1, 0, 1, 0, 1, Stuff::WOOD, 0},
    {"trim", "woodpaint", 0x9b9080, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"sash", "woodpaint", 0xd4d0c6, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"door", "woodpaint", 0x7d6a52, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"shut_green", "woodpaint", 0x4f7257, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"shut_blue", "woodpaint", 0x466a8d, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"shut_red", "woodpaint", 0x84473c, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"shut_brown", "woodpaint", 0x6f4c36, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"shut_rose", "woodpaint", 0xc4826f, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"shut_mint", "woodpaint", 0x8fbba0, 1, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"hall_panel", "battens", 0, 1, 0, 1, 0, 1, Stuff::WOOD, 0},
    {"hall_brown", "wood", 0x3c2a1e, 0.7f, 0, 1, 0, 1, Stuff::WOOD, MF_GRAIN},
    {"hay", "hay", 0, 1, 0, 1, 0, 1, Stuff::LEAF, 0},
    {"cardboard", "cardboard", 0, 1, 0, 1, 0, 1, Stuff::PAPER, 0},
    // ---- roofs, sheet, metal
    {"rooftile", "rooftile", 0, 1, 0, 1, 0, 1, Stuff::TILE, 0},
    {"shingles", "shingles", 0, 1, 0, 1, 0, 1, Stuff::TILE, 0},
    {"tin", "tin", 0, 1, 1, 1, 0, 1, Stuff::TIN, 0},
    {"tin_rust", "tin", 0x8c6a54, 1.1f, 0.5f, 1, 0, 1, Stuff::TIN, 0},
    {"frost_wall", "tin", 0x86a9c4, 1, 0.2f, 1, 0, 1, Stuff::TIN, 0},
    {"rust", "rust", 0, 1, 0.2f, 1, 0, 1, Stuff::METAL, 0},
    {"metal", "metal", 0x7f858a, 1, 0.35f, 1, 0, 1, Stuff::METAL, 0},
    {"olive", "metal", 0x565c42, 1.1f, 0, 1, 0, 1, Stuff::METAL, 0},
    {"paint", "metal", 0, 1, 0, 1, 0, 1, Stuff::METAL, MF_TINTED},
    {"carpaint", "metal", 0, 0.55f, 0, 0.6f, 0, 1.5f, Stuff::METAL, MF_TINTED},
    {"aircraft", "metal", 0, 0.8f, 0.3f, 1, 0, 1.5f, Stuff::METAL, MF_TINTED},
    {"steel", "steel", 0x8c8e90, 1.2f, 1, 1, 0, 1, Stuff::METAL, 0},
    {"chrome", "steel", 0xc4c6c8, 0.5f, 1, 0.5f, 0, 1, Stuff::METAL, 0},
    {"iron", "metal", 0x2a2b2e, 1.3f, 0.4f, 1, 0, 1, Stuff::METAL, 0},
    {"wire", "steel", 0x6a6965, 1.5f, 1, 1, 0, 1, Stuff::METAL, 0},
    {"duct", "steel", 0xaeb3b7, 1.1f, 1, 1, 0, 2, Stuff::TIN, 0},
    {"hall_dark", "metal", 0x2b2d31, 0.9f, 0.3f, 1, 0, 1, Stuff::METAL, 0},
    {"charred", "rust", 0x201c19, 1.1f, 0, 1, 0, 1, Stuff::METAL, 0},
    {"jailbars", "bars", 0, 1, 0.5f, 1, 0, 1, Stuff::METAL, MF_CUT | MF_THIN},
    {"chainlink", "mesh", 0, 1, 0.8f, 1, 0, 1, Stuff::METAL, MF_CUT | MF_THIN},
    // ---- what is soft, and small things
    {"cloth", "cloth", 0, 1, 0, 1, 0, 1, Stuff::CLOTH, MF_TINTED | MF_THIN},
    {"seat", "cloth", 0x3d5c8c, 1, 0, 1, 0, 1, Stuff::CLOTH, 0},
    {"headrest", "cloth", 0xa9adb0, 1, 0, 1, 0, 1, Stuff::CLOTH, 0},
    {"mattress", "cloth", 0x9d9a8a, 1, 0, 1, 0, 1.5f, Stuff::CLOTH, 0},
    {"canvas", "canvas", 0xa9a184, 1, 0, 1, 0, 1, Stuff::CLOTH, MF_THIN},
    {"canvas_mil", "canvas", 0x6c7150, 1, 0, 1, 0, 1, Stuff::CLOTH, MF_THIN},
    {"burlap", "burlap", 0, 1, 0, 1, 0, 1, Stuff::CLOTH, 0},
    {"rope", "burlap", 0x9a8461, 1, 0, 1, 0, 0.3f, Stuff::CLOTH, 0},
    {"rubber", "rubber", 0x232220, 1.2f, 0, 1, 0, 1, Stuff::RUBBER, 0},
    {"tire", "rubber", 0x262524, 1.3f, 0, 1, 0, 1, Stuff::RUBBER, 0},
    {"plastic", "rubber", 0x8d9296, 0.8f, 0, 1, 0, 1, Stuff::RUBBER, 0},
    {"cabin", "rubber", 0, 1.1f, 0, 1, 0, 1, Stuff::RUBBER, MF_TINTED},
    {"cabin_fine", "rubber", 0, 1.1f, 0, 1, 0, 1, Stuff::RUBBER, MF_TINTED},
    {"bin", "plain", 0x9c9b94, 1, 0, 1, 0, 1, Stuff::RUBBER, 0},
    {"cabinwall", "plain", 0x85847d, 1, 0, 1, 0, 1, Stuff::RUBBER, 0},
    {"binlatch", "plain", 0x3f4246, 1, 0, 1, 0, 1, Stuff::RUBBER, 0},
    {"dark", "plain", 0x141312, 1.2f, 0, 1, 0, 1, Stuff::RUBBER, 0},
    {"bone", "plain", 0xb7ac94, 1, 0, 1, 0, 1, Stuff::FLESH, 0},
    {"blood", "plain", 0x3c0605, 0.4f, 0, 1, 0, 1, Stuff::FLESH, 0},
    {"bottle", "plain", 0x2c3a26, 0.2f, 0, 0, 0, 1, Stuff::GLASS, 0},
    {"bottle_brown", "plain", 0x3e2410, 0.2f, 0, 0, 0, 1, Stuff::GLASS, 0},
    {"taillight", "plain", 0x6a0f0a, 0.3f, 0, 0, 0, 1, Stuff::GLASS, 0},
    {"leaf", "leaves", 0x42592a, 1, 0, 1, 0, 1, Stuff::LEAF, 0},
    {"leaves", "leaves", 0, 1, 0, 1, 0, 1, Stuff::LEAF, MF_CUT | MF_THIN},
    {"weeds", "leaves", 0x5f6b33, 1, 0, 1, 0, 1, Stuff::LEAF, MF_CUT | MF_THIN},
    {"bloom", "leaves", 0xb0405a, 1, 0, 1, 0, 0.6f, Stuff::LEAF, 0},
    {"camo", "camo_wood", 0, 1, 0, 1, 0, 1, Stuff::METAL, MF_TINTED},
    {"camo_sand", "camo_sand", 0, 1, 0, 1, 0, 1, Stuff::METAL, MF_TINTED},
    {"camo_grey", "camo_grey", 0, 1, 0, 1, 0, 1, Stuff::METAL, MF_TINTED},
    // ---- what things are inside, where they have broken
    {"broken_brick", "broken", 0xc8c2b8, 1, 0, 1, 0, 1, Stuff::BRICK, MF_NOWEAR},
    {"broken_plaster", "broken", 0xc8c2b8, 1, 0, 1, 0, 1, Stuff::PLASTER, MF_NOWEAR},
    {"broken_concrete", "broken", 0xc8c2b8, 1, 0, 1, 0, 1, Stuff::CONCRETE, MF_NOWEAR},
    {"broken_stone", "broken", 0xc8c2b8, 1, 0, 1, 0, 1, Stuff::STONE, MF_NOWEAR},
    {"broken_wood", "splinter", 0, 1, 0, 1, 0, 1, Stuff::WOOD, MF_NOWEAR},
    {"broken_metal", "steel", 0x5a5652, 1.4f, 0.8f, 1, 0, 1, Stuff::METAL, MF_NOWEAR},
    {"broken_snow", "snow", 0, 1, 0, 1, 0, 0.5f, Stuff::SNOW, MF_NOWEAR},
    {"broken_ice", "ice", 0xb8d6e2, 1.5f, 0, 1, 0, 0.5f, Stuff::ICE, MF_NOWEAR},
    {"rebar", "rust", 0x5c3a28, 1, 0.5f, 1, 0, 0.3f, Stuff::METAL, MF_NOWEAR},
    {"crack", "plain", 0x1c1815, 1, 0, 0, 0, 1, Stuff::CONCRETE, MF_NOWEAR},
    // ---- glass
    {"glass", "plain", 0x9fb4ba, 0.1f, 0, 0, 0, 1, Stuff::GLASS, MF_GLASS},
    {"carglass", "plain", 0x2c383d, 0.1f, 0, 0, 0, 1, Stuff::GLASS, MF_GLASS},
    {"canopy", "plain", 0x2c383d, 0.1f, 0, 0, 0, 1, Stuff::GLASS, MF_GLASS},
    {"hall_night", "plain", 0x0a1018, 0.12f, 0, 0, 0, 1, Stuff::GLASS, 0},
    // ---- what shines
    {"hall_lamp", "plain", 0xfff1da, 1, 0, 0, 9, 1, Stuff::GLASS, MF_GLOW},
    {"hall_glow", "plain", 0xfbeed6, 1, 0, 0, 5, 1, Stuff::GLASS, MF_GLOW},
    {"lampglow", "plain", 0xffe6bd, 1, 0, 0, 9, 1, Stuff::GLASS, MF_GLOW},
    {"tube", "plain", 0xf0f5ff, 1, 0, 0, 10, 1, Stuff::GLASS, MF_GLOW},
    {"emissive_red", "plain", 0xff3a24, 1, 0, 0, 5, 1, Stuff::GLASS, MF_GLOW},
    {"ember", "plain", 0xff6a20, 1, 0, 0, 5, 1, Stuff::GLASS, MF_GLOW},
    {"acid", "plain", 0x9cff3c, 1, 0, 0, 3, 1, Stuff::GLASS, MF_GLOW},
    {"flare", "plain", 0xff5a30, 1, 0, 0, 9, 1, Stuff::GLASS, MF_GLOW},
    // ---- not drawn (print, and stains laid on other things: the game's own marks do that)
    {"labels", "plain", 0xb7b09c, 1, 0, 0, 0, 1, Stuff::PAPER, 0},
    {"stencil", "plain", 0, 1, 0, 0, 0, 1, Stuff::PAPER, MF_SKIP},
    {"blood_decal", "plain", 0, 1, 0, 0, 0, 1, Stuff::FLESH, MF_SKIP},
    {"acid_glow", "plain", 0, 1, 0, 0, 0, 1, Stuff::FLESH, MF_SKIP},
    // ---- of the game's own (not in any map)
    {"brass", "plain", 0xd9a548, 0.42f, 1, 0, 0, 1, Stuff::METAL, MF_NOWEAR | MF_TINTED},
    // ---- what has come since (always at the end: finished maps and models know them by their numbers). The motor show's; and print, what is shown on a
    // screen and what hangs on a wall (tools/prints.mjs: its sheets, one after the other)
    {"hall_black", "wallpaint", 0x14161a, 1.2f, 0, 1, 0, 1, Stuff::PLASTER, 0},
    {"hall_gloss", "porcelain", 0x4a4f57, 0.85f, 0, 1, 0, 1, Stuff::TILE, 0},
    {"hall_floor", "epoxy", 0, 1, 0, 1, 0, 1, Stuff::CONCRETE, 0},
    {"hall_navy", "carpet", 0x1f3a58, 1, 0, 1, 0, 1, Stuff::CLOTH, 0},
    {"brass_plate", "steel", 0xc79a4a, 0.6f, 1, 0.5f, 0, 1, Stuff::METAL, 0},
    {"hall_warm", "plain", 0xffd9a3, 1, 0, 0, 6, 1, Stuff::GLASS, MF_GLOW},
    {"hall_edge", "plain", 0x8fd6ff, 1, 0, 0, 5, 1, Stuff::GLASS, MF_GLOW},
    {"print0", "print0", 0, 1, 0, 0, 2.1f, 1, Stuff::GLASS, MF_GLOW | MF_PRINT},
    {"print1", "print1", 0, 1, 0, 0, 2.1f, 1, Stuff::GLASS, MF_GLOW | MF_PRINT},
    {"print2", "print2", 0, 1, 0, 0, 2.1f, 1, Stuff::GLASS, MF_GLOW | MF_PRINT},
    {"print3", "print3", 0, 1, 0, 0, 0, 1, Stuff::CLOTH, MF_PRINT},
    {"print4", "print4", 0, 1, 0, 0, 0, 1, Stuff::CLOTH, MF_PRINT},
    {"print5", "print5", 0, 1, 0, 0, 0, 1, Stuff::CLOTH, MF_PRINT},
    {"print6", "print6", 0, 1, 0, 0, 0, 1, Stuff::PAPER, MF_PRINT},
    {"print7", "print7", 0, 1, 0, 0, 0, 1, Stuff::PAPER, MF_PRINT},
    // (the night of the storm: white steel, light that runs along its strips and rings, the street, the houses across it, and what stands in the tank)
    {"print8", "print8", 0, 1, 0, 0, 2.3f, 1, Stuff::GLASS, MF_GLOW | MF_PRINT},
    {"hall_steel", "metal", 0xd6dade, 0.85f, 0, 0.6f, 0, 1, Stuff::METAL, 0},
    {"hall_run", "plain", 0x8fd6ff, 1, 0, 0, 5, 1, Stuff::GLASS, MF_GLOW},
    {"hall_ring", "plain", 0xa8dcff, 1, 0, 0, 5, 1, Stuff::GLASS, MF_GLOW},
    {"hall_violet", "plain", 0xc07bff, 1, 0, 0, 5, 1, Stuff::GLASS, MF_GLOW},
    {"street_lamp", "plain", 0xffb870, 1, 0, 0, 14, 1, Stuff::GLASS, MF_GLOW},
    {"terrace", "porcelain", 0x77797a, 1.5f, 0, 1.2f, 0, 1, Stuff::STONE, 0},
    {"city", "concrete", 0x55524e, 1, 0, 0.6f, 0, 2, Stuff::CONCRETE, 0},
    {"tank_glass", "plain", 0xa8d4de, 0.1f, 0, 0, 0, 1, Stuff::GLASS, MF_GLASS},
    {"tank_lamp", "plain", 0xeef6ff, 1, 0, 0, 12, 1, Stuff::GLASS, MF_GLOW},
    {"tank_sand", "sand", 0xdccca4, 1, 0, 1, 0, 0.5f, Stuff::SAND, 0},
    {"coral_pink", "broken", 0xd9607c, 0.8f, 0, 0.7f, 0, 0.35f, Stuff::STONE, MF_NOWEAR},
    {"coral_gold", "broken", 0xe09a30, 0.8f, 0, 0.7f, 0, 0.35f, Stuff::STONE, MF_NOWEAR},
    {"coral_violet", "broken", 0x8650b8, 0.8f, 0, 0.7f, 0, 0.35f, Stuff::STONE, MF_NOWEAR},
    {"coral_white", "broken", 0xe2ddcc, 0.8f, 0, 0.7f, 0, 0.35f, Stuff::STONE, MF_NOWEAR},
    {"coral_teal", "broken", 0x2fa79a, 0.8f, 0, 0.7f, 0, 0.35f, Stuff::STONE, MF_NOWEAR},
    // (the squares before it and its roof)
    {"roofing", "asphalt", 0x55585b, 1, 0, 1, 0, 1.4f, Stuff::CONCRETE, 0},
    {"sign_white", "plain", 0xfff4e2, 1, 0, 0, 7, 1, Stuff::GLASS, MF_GLOW},
    {"sign_red", "plain", 0xff2a16, 1, 0, 0, 6, 1, Stuff::GLASS, MF_GLOW},
    {"flood_lamp", "plain", 0xe8f1ff, 1, 0, 0, 16, 1, Stuff::GLASS, MF_GLOW},
    {"globe_ring", "plain", 0xa6dcff, 1, 0, 0, 7, 1, Stuff::GLASS, MF_GLOW},
    {"pool_water", "porcelain", 0x142630, 0.5f, 0, 0.3f, 0, 1, Stuff::STONE, 0},
    {"line_white", "concrete", 0xd2d1cb, 0.9f, 0, 0.6f, 0, 1, Stuff::CONCRETE, MF_NOWEAR},
    {"kerb_red", "concrete", 0xb02418, 0.9f, 0, 0.6f, 0, 1, Stuff::CONCRETE, MF_NOWEAR},
    // (the escalators: their steps, and the yellow edge of those)
    {"belt_step", "treads", 0, 1, 0.75f, 1, 0, 1, Stuff::METAL, MF_NOWEAR},
    {"belt_yellow", "plain", 0xd9a514, 0.75f, 0, 0, 0, 1, Stuff::METAL, MF_NOWEAR},
    {"sign_green", "plain", 0x2cff6a, 1, 0, 0, 5, 1, Stuff::GLASS, MF_GLOW},
};
#undef M
const MatDef* matDefs() { return DEFS; }
int brokenMat(Stuff s) {
  static const int B = matOf("broken_brick"), P = matOf("broken_plaster"), C = matOf("broken_concrete"), S = matOf("broken_stone"), W = matOf("broken_wood"), M = matOf("broken_metal"), N = matOf("broken_snow"), I = matOf("broken_ice");
  switch (s) {
    case Stuff::BRICK: return B;
    case Stuff::PLASTER: return P;
    case Stuff::CONCRETE: return C;
    case Stuff::WOOD: case Stuff::PAPER: return W;
    case Stuff::METAL: case Stuff::TIN: return M;
    case Stuff::SNOW: return N;
    case Stuff::ICE: return I;
    default: return S;
  }
}
vec3 brokenTint(int mat) {
  const MatDef& d = matDefs()[mat];
  auto lin = [](u32 h) { auto f = [](float c) { return c <= 0.04045f ? c / 12.92f : std::pow((c + 0.055f) / 1.055f, 2.4f); }; return vec3(f(((h >> 16) & 255) / 255.0f), f(((h >> 8) & 255) / 255.0f), f((h & 255) / 255.0f)); };
  vec3 in;
  switch (d.stuff) {
    case Stuff::BRICK: in = lin(0xa2705a); break;
    case Stuff::PLASTER: in = lin(0xab9078); break;
    case Stuff::CONCRETE: in = lin(0x9d9a92); break;
    case Stuff::STONE: case Stuff::TILE: case Stuff::ROCK: in = lin(0xaca08d); break;
    default: return vec3(1.0f);
  }
  vec3 out = d.color ? lin(d.color) : in, base = lin(0xc8c2b8);
  return vmin(mix(in, out, 0.45f) / base, vec3(1.0f));
}
int matCount() { return (int)countOf(DEFS); }
int matOf(std::string_view name) {
  static const auto* at = [] {
    auto* m = new std::unordered_map<std::string_view, int>;
    for (int i = 0; i < (int)countOf(DEFS); i++) (*m)[DEFS[i].name] = i;
    return m;
  }();
  auto it = at->find(name);
  return it == at->end() ? 0 : it->second;
}
