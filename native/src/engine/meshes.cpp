#include "meshes.h"

const GunSurface GUN_SURFACES[] = {{"g_metal", 0.14f}, {"g_steel", 0.16f}, {"g_polymer", 0.07f}, {"g_walnut", 0.42f}, {"g_ash", 0.4f}, {"g_tape", 0.09f}, {"g_rag", 0.09f}, {"g_leather", 0.1f}, {"g_sleeve", 0.16f}, {"g_plain", 0.12f}};
const int GUN_SURFACE_COUNT = (int)(sizeof GUN_SURFACES / sizeof GUN_SURFACES[0]);
const GunLook GUN_LOOKS[GM_COUNT] = {
    /* wood */ {3, 0.40f, 0.155f, 0.052f, 0.045f, 0.40f, 1.0f},
    /* walnut */ {3, 0.20f, 0.075f, 0.030f, 0.045f, 0.38f, 1.0f},
    /* metal */ {0, 0.050f, 0.052f, 0.058f, 0.24f, 0.40f, 1.0f},
    /* steel */ {1, 0.20f, 0.205f, 0.215f, 0.46f, 0.30f, 1.0f},
    /* polymer */ {2, 0.034f, 0.034f, 0.036f, 0.045f, 0.56f, 1.0f},
    /* tape */ {5, 0.30f, 0.30f, 0.31f, 0.04f, 0.72f, 1.0f},
    /* rust */ {0, 0.16f, 0.065f, 0.030f, 0.06f, 0.85f, 1.6f},
    /* glass */ {9, 0.30f, 0.32f, 0.33f, 0.06f, 0.10f, 0.0f},
    /* rag */ {6, 0.48f, 0.42f, 0.32f, 0.03f, 0.92f, 1.2f},
    /* leather */ {7, 0.19f, 0.10f, 0.045f, 0.045f, 0.55f, 1.0f},
    /* ash */ {4, 0.66f, 0.44f, 0.24f, 0.045f, 0.48f, 1.0f},
    /* blood */ {9, 0.20f, 0.012f, 0.010f, 0.05f, 0.35f, 0.5f},
    /* skin */ {9, 0.60f, 0.34f, 0.22f, 0.035f, 0.52f, 0.6f},
    /* sleeve */ {8, 0.42f, 0.42f, 0.42f, 0.03f, 0.88f, 1.0f},
    /* glove */ {7, 0.19f, 0.185f, 0.175f, 0.04f, 0.72f, 0.8f},
    /* plain */ {9, 0.76f, 0.76f, 0.76f, 0.045f, 0.45f, 0.4f},
};
