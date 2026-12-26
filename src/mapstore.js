const KEY = "survive-maps-v1";

export const STUDIO_ASSETS = [
  { id: "pine", name: "Pine", solid: 0.45 },
  { id: "pine_b", name: "Pine B", solid: 0.45 },
  { id: "rock_a", name: "Rock A", solid: 0.5 },
  { id: "rock_b", name: "Rock B", solid: 0.5 },
  { id: "rock_c", name: "Rock C", solid: 0.5 },
  { id: "log", name: "Log", solid: 0.7 },
  { id: "log_small", name: "Small Log", solid: 0.4 },
  { id: "stump", name: "Stump", solid: 0.4 },
  { id: "barrel", name: "Barrel", solid: 0.4 },
  { id: "barrel_open", name: "Open Barrel", solid: 0.4 },
  { id: "crate", name: "Crate", solid: 0.45 },
  { id: "crate_large", name: "Large Crate", solid: 0.7 },
  { id: "chest", name: "Chest", solid: 0.45 },
  { id: "campfire", name: "Campfire", solid: 0.4 },
  { id: "fence", name: "Fence", solid: 0.5 },
  { id: "tent", name: "Tent", solid: 1.1 },
  { id: "workbench", name: "Workbench", solid: 0.7 },
  { id: "bedroll", name: "Bedroll", solid: 0 },
  { id: "planks", name: "Planks", solid: 0 },
  { id: "woodpile", name: "Woodpile", solid: 0.5 },
  { id: "bucket", name: "Bucket", solid: 0 },
  { id: "cabin", name: "Cabin", solid: 2.4 },
  { id: "sedan", name: "Sedan", solid: 1.6 },
  { id: "billboard", name: "Billboard", solid: 0.6 },
  { id: "sign", name: "Sign", solid: 0.3 },
  { id: "walker", name: "Walker", solid: 0 },
  { id: "corpse", name: "Corpse", solid: 0 },
  { id: "loot_bandage", name: "Bandage", solid: 0 },
  { id: "loot_ammo", name: "Ammo", solid: 0 },
  { id: "loot_fuel", name: "Fuel", solid: 0 },
  { id: "loot_toolbox", name: "Toolbox", solid: 0 },
];

function uid() {
  return `p${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
}

export function valleyMap() {
  return { id: "harlan", name: "Harlan Valley", base: "valley", placements: [] };
}

export function loadMaps() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (raw && Array.isArray(raw.maps) && raw.maps.length) {
      const maps = raw.maps.map((map) => ({
        id: String(map.id || uid()),
        name: String(map.name || "Map").slice(0, 28),
        base: map.base === "blank" ? "blank" : "valley",
        placements: Array.isArray(map.placements) ? map.placements : [],
      }));
      if (!maps.some((map) => map.id === "harlan")) maps.unshift(valleyMap());
      const active = maps.some((map) => map.id === raw.active) ? raw.active : "harlan";
      return { active, maps };
    }
  } catch {
    /* start from the valley */
  }
  return { active: "harlan", maps: [valleyMap()] };
}

export function saveMaps(store) {
  localStorage.setItem(KEY, JSON.stringify(store));
}

export function activeMap(store = loadMaps()) {
  return store.maps.find((map) => map.id === store.active) || store.maps[0];
}

export function newPlacement(asset, x, z) {
  return { id: uid(), asset, x, z, yaw: 0, scale: 1 };
}

export function assetInfo(id) {
  return STUDIO_ASSETS.find((item) => item.id === id) || { id, name: id, solid: 0 };
}
