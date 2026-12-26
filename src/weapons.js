const CLASSES = [
  ["Pistol", 28, 320, 12, 1.4, 0.012, 42, 1.6],
  ["SMG", 18, 780, 30, 1.8, 0.028, 38, 1.8],
  ["Rifle", 24, 620, 30, 2.1, 0.016, 70, 2.2],
  ["Shotgun", 12, 70, 6, 2.4, 0.07, 18, 2.8],
  ["DMR", 42, 180, 10, 2.2, 0.008, 90, 2.4],
  ["LMG", 22, 700, 60, 3.4, 0.03, 64, 2.0],
  ["Sniper", 78, 42, 5, 2.8, 0.002, 120, 3.2],
];

const NAMES = [
  "Vale", "Pike", "Rook", "Moth", "Harrow", "Silt", "Keel", "Brant", "Nock", "Dun",
  "Fathom", "Quill", "Rivet", "Ash", "Marl", "Crow", "Bent", "Holt", "Ire", "Jib",
  "Kite", "Lumen", "Mire", "Nave", "Oxbow", "Prow", "Quarry", "Rasp", "Spur", "Tern",
  "Umber", "Vesper", "Wick", "Yarrow", "Zinc", "Barge", "Cinder", "Drift", "Ember",
];

export const WEAPONS = NAMES.map((name, i) => {
  const cls = CLASSES[i % CLASSES.length];
  const tier = 1 + (i % 5) * 0.04;
  return {
    id: name.toLowerCase(),
    name,
    kind: cls[0],
    damage: Math.round(cls[1] * tier),
    rpm: cls[2],
    mag: cls[3],
    reload: cls[4],
    spread: cls[5],
    range: cls[6],
    recoil: cls[7],
    pellets: cls[0] === "Shotgun" ? 7 : 1,
    head: cls[0] === "Sniper" ? 1.5 : 1.75,
  };
});

export function weaponById(id) {
  return WEAPONS.find((gun) => gun.id === id) || WEAPONS[0];
}
