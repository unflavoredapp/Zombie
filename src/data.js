export const SAVE_KEY = "survive-the-night-v1";

export const ACTIONS = [
  { id: "forward", label: "Move forward", group: "Movement", defaults: ["KeyW", "ArrowUp"] },
  { id: "back", label: "Move back", group: "Movement", defaults: ["KeyS", "ArrowDown"] },
  { id: "left", label: "Strafe left", group: "Movement", defaults: ["KeyA", "ArrowLeft"] },
  { id: "right", label: "Strafe right", group: "Movement", defaults: ["KeyD", "ArrowRight"] },
  { id: "jump", label: "Jump", group: "Movement", defaults: ["Space", ""] },
  { id: "sprint", label: "Sprint", group: "Movement", defaults: ["ShiftLeft", "ShiftRight"] },
  { id: "crouch", label: "Crouch", group: "Movement", defaults: ["ControlLeft", "KeyC"] },
  { id: "fire", label: "Fire", group: "Combat", defaults: ["Mouse0", ""] },
  { id: "aim", label: "Aim", group: "Combat", defaults: ["Mouse2", ""] },
  { id: "reload", label: "Reload", group: "Combat", defaults: ["KeyR", ""] },
  { id: "melee", label: "Melee", group: "Combat", defaults: ["KeyV", ""] },
  { id: "interact", label: "Interact", group: "World", defaults: ["KeyE", ""] },
  { id: "flashlight", label: "Flashlight", group: "World", defaults: ["KeyF", ""] },
  { id: "knife", label: "Knife", group: "Combat", defaults: ["Digit1", ""] },
  { id: "pistol", label: "Pistol", group: "Combat", defaults: ["Digit2", ""] },
  { id: "rifle", label: "Rifle", group: "Combat", defaults: ["Digit3", ""] },
  { id: "supplies", label: "Spawn", group: "World", defaults: ["KeyB", ""] },
  { id: "inventory", label: "Inventory", group: "World", defaults: ["KeyI", "Tab"] },
  { id: "map", label: "Map", group: "World", defaults: ["KeyM", ""] },
  { id: "pause", label: "Pause", group: "World", defaults: ["Escape", "KeyP"] },
];

export const SURVIVORS = [
  {
    id: "mara",
    name: "Mara Quinn",
    role: "Park Ranger",
    blurb: "Knows the tree line. Starts each run with extra wood.",
    bonus: { wood: 2 },
  },
  {
    id: "cole",
    name: "Cole Brennan",
    role: "Mechanic",
    blurb: "The sedan listens to him. Car repairs take less scrap.",
    bonus: { scrapSave: 2 },
  },
  {
    id: "nia",
    name: "Nia Okonkwo",
    role: "Nurse",
    blurb: "Keeps a clean kit. Bandages restore more health.",
    bonus: { heal: 20 },
  },
  {
    id: "rhett",
    name: "Rhett Calder",
    role: "Hunter",
    blurb: "Takes the shot that counts. Headshots hit harder.",
    bonus: { headshot: 0.35 },
  },
  {
    id: "june",
    name: "June Pell",
    role: "Runner",
    blurb: "Gets there and back. Moves faster while sprinting.",
    bonus: { sprint: 0.12 },
  },
  {
    id: "tomas",
    name: "Tomas Vega",
    role: "Scavenger",
    blurb: "Finds the useful pile. Search crates turn up extra scrap.",
    bonus: { scrapFind: 1 },
  },
];

export const PERKS = [
  { id: "thickSkin", branch: "Survivor", name: "Thick Skin", level: 2, blurb: "+20 max health.", apply: { health: 20 } },
  { id: "deepLungs", branch: "Survivor", name: "Deep Lungs", level: 4, blurb: "Sprint drain is slower.", apply: { stamina: 0.2 } },
  { id: "fieldMedic", branch: "Support", name: "Field Medic", level: 2, blurb: "Bandages heal 15 more.", apply: { heal: 15 } },
  { id: "quickStudy", branch: "Support", name: "Quick Study", level: 4, blurb: "Earn 15% more XP.", apply: { xp: 0.15 } },
  { id: "fleetFoot", branch: "Movement", name: "Fleet Foot", level: 2, blurb: "Walk and sprint 8% faster.", apply: { speed: 0.08 } },
  { id: "quietSteps", branch: "Movement", name: "Quiet Steps", level: 4, blurb: "Zombies notice you later.", apply: { quiet: 0.25 } },
  { id: "steadyGrip", branch: "Gunner", name: "Steady Grip", level: 2, blurb: "Less recoil while firing.", apply: { recoil: 0.25 } },
  { id: "quickHands", branch: "Gunner", name: "Quick Hands", level: 4, blurb: "Reload 15% faster.", apply: { reload: 0.15 } },
  { id: "lightFingers", branch: "Scavenger", name: "Light Fingers", level: 2, blurb: "Crates open faster.", apply: { search: 0.3 } },
  { id: "lumberjack", branch: "Scavenger", name: "Lumberjack", level: 4, blurb: "Wood piles give one extra.", apply: { wood: 1 } },
];

export const LOADOUTS = [
  { id: "spareAmmo", name: "Spare Magazine", blurb: "Start with 16 extra rounds." },
  { id: "kit", name: "Field Kit", blurb: "Start with one bandage." },
  { id: "boards", name: "Board Bundle", blurb: "Start with 2 wood." },
];

export const LIGHTS = [
  { id: "warm", name: "Warm", color: 0xffd7a1, level: 1 },
  { id: "white", name: "White", color: 0xf4f7ff, level: 2 },
  { id: "red", name: "Signal", color: 0xff6a55, level: 4 },
  { id: "green", name: "Trail", color: 0xb6ff8a, level: 6 },
];

export const RECIPES = [
  { id: "rope", name: "Rope", cat: "basics", blurb: "Coarse hemp rope.", cost: 15, mats: { cloth: 3 }, gives: "rope" },
  { id: "torch", name: "Gunpowder", cat: "basics", blurb: "A dry mix for shells.", cost: 25, mats: { scrap: 2, cloth: 1 }, gives: "powder" },
  { id: "batteries", name: "Batteries", cat: "basics", blurb: "Cells for a light or a radio.", cost: 25, mats: { scrap: 2 }, gives: "parts" },
  { id: "campfire", name: "Campfire", cat: "basics", blurb: "A small fire kit.", cost: 20, mats: { wood: 3 }, gives: "firekit" },
  { id: "ammo9", name: "9mm Ammo", cat: "basics", blurb: "Twelve pistol rounds.", cost: 20, mats: { powder: 1, scrap: 1 }, gives: "reserve", amount: 12 },
  { id: "cooked", name: "Cooked Venison", cat: "healing", blurb: "A hot meal after a hunt.", cost: 25, mats: { wood: 1, cloth: 1 }, gives: "bandage" },
  { id: "painkillers", name: "Painkillers", cat: "healing", blurb: "Takes the edge off a hit.", cost: 40, mats: { cloth: 1, scrap: 1 }, gives: "bandage" },
  { id: "drink", name: "Energy Drink", cat: "healing", blurb: "A short burst of stamina.", cost: 20, mats: { cloth: 1 }, gives: "bandage" },
  { id: "bandage", name: "Bandage", cat: "healing", blurb: "Cloth wrap for a wound.", cost: 10, mats: { cloth: 2 }, gives: "bandage" },
  { id: "medkit", name: "Medkit", cat: "healing", blurb: "A fuller field dressing.", cost: 40, mats: { cloth: 2, scrap: 1 }, gives: "medkit" },
  { id: "knife", name: "Hunting Knife", cat: "melee", blurb: "A sharper blade.", cost: 30, mats: { scrap: 3 }, gives: "knife" },
  { id: "bat", name: "Baseball Bat", cat: "melee", blurb: "A solid swing for close nights.", cost: 15, mats: { wood: 2 }, gives: "bat" },
  { id: "machete", name: "Machete", cat: "melee", blurb: "Clears brush and the dead.", cost: 50, mats: { scrap: 3, wood: 1 }, gives: "knife" },
  { id: "nunchucks", name: "Nunchucks", cat: "melee", blurb: "Fast and mean up close.", cost: 50, mats: { wood: 2, cloth: 1 }, gives: "bat" },
  { id: "spiked", name: "Spiked Bat", cat: "melee", blurb: "Heavy melee for close nights.", cost: 50, mats: { wood: 2, scrap: 2 }, gives: "bat" },
  { id: "pickaxe", name: "Pickaxe", cat: "melee", blurb: "Breaks rock and skulls.", cost: 40, mats: { wood: 1, scrap: 3 }, gives: "scrap" },
  { id: "shells", name: "Shotgun Shells", cat: "firearms", blurb: "Four shells for a found gun.", cost: 35, mats: { powder: 1, scrap: 1 }, gives: "shells" },
  { id: "boards", name: "Board Bundle", cat: "building", blurb: "Planks ready for a window.", cost: 12, mats: { wood: 2 }, gives: "boards" },
  { id: "nails", name: "Nail Box", cat: "building", blurb: "Holds boards longer.", cost: 18, mats: { scrap: 2 }, gives: "nails" },
  { id: "padded", name: "Padded Jacket", cat: "armor", runCat: "armor", bench: true, blurb: "Armor at a workbench. Absorbs 30% damage.", cost: 60, mats: { cloth: 6, tape: 1, leather: 2 }, gives: "armor" },
  { id: "pack", name: "Backpack", cat: "armor", runCat: "utility", blurb: "A larger carry bag.", cost: 35, mats: { cloth: 4, tape: 1 }, gives: "pack" },
  { id: "kevlar", name: "Kevlar Vest", cat: "armor", runCat: "armor", bench: true, locked: true, blurb: "Heavy armor. Learn it with skulls, then craft it once.", cost: 150, mats: { cloth: 4, scrap: 3, leather: 2 }, gives: "kevlar" },
];

export const RECIPE_CATS = [
  ["all", "All"],
  ["basics", "Basics"],
  ["healing", "Healing"],
  ["melee", "Melee"],
  ["firearms", "Firearms"],
  ["building", "Building"],
  ["armor", "Gear"],
];

export const CRAFT_CATS = [
  ["all", "All"],
  ["weapons", "Weapons"],
  ["ammo", "Ammo"],
  ["throw", "Throw"],
  ["armor", "Armor"],
  ["meds", "Meds"],
  ["utility", "Utility"],
];

export const MAT_LABELS = {
  cloth: "Cloth",
  tape: "Duct Tape",
  leather: "Leather",
  scrap: "Scrap Metal",
  wood: "Wood",
  fuel: "Fuel",
  powder: "Gunpowder",
  parts: "Parts",
};

export const PART_LABELS = {
  battery: "Car Battery",
  tire: "Spare Tire",
  plugs: "Spark Plugs",
  belt: "Fan Belt",
  jerry: "Jerry Can",
  scrapkit: "Scrap Kit",
  toolbox: "Toolbox",
};

export const PLACES = [
  { id: "camp", name: "Survivor's Camp", sub: "The cabin", x: 0, z: -10, kind: "camp" },
  { id: "car", name: "The Breakdown", sub: "Your car", x: 7.2, z: 9.5, kind: "car" },
  { id: "gas", name: "Search Route 9 Gas Station", sub: "Car Battery", x: -16, z: 12, kind: "lead", part: "battery" },
  { id: "clinic", name: "Search Mercy Clinic", sub: "Jerry Can", x: 18, z: -16, kind: "lead", part: "jerry" },
  { id: "fair", name: "Search Tri-County Fair", sub: "Spare Tire", x: -22, z: -6, kind: "lead", part: "tire" },
  { id: "dock", name: "Search Blackwater Dock", sub: "Spark Plugs", x: 22, z: 14, kind: "lead", part: "plugs" },
  { id: "lodge", name: "Search Elk Ridge Lodge", sub: "Fan Belt", x: -8, z: -20, kind: "lead", part: "belt" },
  { id: "hollow", name: "Search Hollow Creek", sub: "Scrap Kit", x: 12, z: 20, kind: "lead", part: "scrapkit" },
  { id: "tower", name: "Elk Ridge Lookout", sub: "Watchtower", x: -1.9, z: 17.4, kind: "place" },
  { id: "bench", name: "Workbench", sub: "Craft armor here", x: 2.4, z: -4.6, kind: "place" },
];

export const ACHIEVEMENTS = [
  { id: "firstBlood", name: "First Blood", cat: "combat", tier: "bronze", blurb: "Put down the first zombie of a run.", goal: 1 },
  { id: "morning", name: "Made It To Morning", cat: "survival", tier: "silver", blurb: "See a night through to dawn.", goal: 1 },
  { id: "hitRoad", name: "Hit The Road", cat: "survival", tier: "gold", blurb: "Escape Harlan Valley in the repaired car.", goal: 1 },
  { id: "sharpshooter", name: "Sharpshooter", cat: "combat", tier: "silver", blurb: "Drop a zombie with a headshot.", goal: 1 },
  { id: "getUp", name: "Get Up!", cat: "survival", tier: "bronze", blurb: "Use a bandage after taking a hit.", goal: 1 },
  { id: "tinkerer", name: "Tinkerer", cat: "places", tier: "bronze", blurb: "Craft an item at the workbench.", goal: 1 },
  { id: "scrapper", name: "Scrapper", cat: "progression", tier: "bronze", blurb: "Pick up 10 scrap across your runs.", goal: 10 },
  { id: "timber", name: "Timber!", cat: "progression", tier: "bronze", blurb: "Gather 10 wood across your runs.", goal: 10 },
  { id: "legs", name: "Stretch Your Legs", cat: "survival", tier: "bronze", blurb: "Cover ground while scavenging.", goal: 1 },
  { id: "regular", name: "Regular", cat: "social", tier: "silver", blurb: "Finish 3 expeditions.", goal: 3 },
  { id: "sidearm", name: "Sidearm", cat: "combat", tier: "bronze", blurb: "Put down a zombie with the pistol.", goal: 1 },
  { id: "boarder", name: "Boarded Up", cat: "places", tier: "bronze", blurb: "Board a cabin window.", goal: 1 },
  { id: "lifer", name: "Lifer", cat: "survival", tier: "gold", blurb: "Play on 30 different days.", goal: 30 },
  { id: "deforest", name: "Deforestation", cat: "progression", tier: "gold", blurb: "Fell 250 trees.", goal: 250 },
  { id: "oneshot", name: "One Shot, One Kill", cat: "combat", tier: "gold", blurb: "Kill 2,500 with a shot to the head.", goal: 2500 },
  { id: "boomstick", name: "Boomstick", cat: "combat", tier: "silver", blurb: "Kill one with a shotgun.", goal: 1 },
];

export const SUPPLIES = [
  { id: "ammo", name: "Pistol Ammo", cost: 8, blurb: "Eight rounds." },
  { id: "shells", name: "Shotgun Shells", cost: 12, blurb: "Four shells." },
  { id: "bandage", name: "Bandage", cost: 10, blurb: "Restore health." },
  { id: "wood", name: "Wood", cost: 6, blurb: "One board's worth." },
  { id: "scrap", name: "Scrap", cost: 8, blurb: "One piece of scrap." },
  { id: "fuel", name: "Fuel", cost: 16, blurb: "One fuel can." },
];

export const CROSSHAIRS = [
  { id: "classic", name: "Classic" },
  { id: "dot", name: "Dot" },
  { id: "cross", name: "Open Cross" },
  { id: "circle", name: "Circle" },
];

export function defaultBinds() {
  const binds = {};
  for (const action of ACTIONS) binds[action.id] = [...action.defaults];
  return binds;
}

export function defaultProfile() {
  return {
    name: "Survivor",
    survivor: "mara",
    loadout: "spareAmmo",
    light: "warm",
    xp: 0,
    level: 1,
    perkPoints: 0,
    perks: [],
    runs: [],
    bestNights: 0,
    bestKills: 0,
    coached: false,
    skulls: 40,
    recipes: ["rope", "bandage"],
    achievements: [],
    stats: { scrap: 0, wood: 0, runs: 0, headshots: 0 },
    settings: {
      quality: "medium",
      fov: 75,
      renderScale: 1,
      frameCap: 0,
      grain: 0.35,
      shadows: false,
      master: 0.8,
      music: 0.4,
      effects: 0.75,
      sensitivity: 1,
      aimSensitivity: 0.7,
      invertY: false,
      crosshair: "classic",
      touch: "auto",
      touchLook: 1,
      buttonSize: 1,
      leftHanded: false,
      binds: defaultBinds(),
    },
  };
}

export function xpForLevel(level) {
  return Math.round(80 + level * 45);
}

export function levelFromXp(xp) {
  let level = 1;
  let remain = xp;
  while (remain >= xpForLevel(level) && level < 40) {
    remain -= xpForLevel(level);
    level += 1;
  }
  return { level, into: remain, need: xpForLevel(level) };
}
