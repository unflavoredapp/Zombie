const PATHS = {
  skull: '<path d="M32 6c-12 0-20 9-20 20 0 7 3 12 8 16v6h6v-4h4v4h4v-4h4v4h6v-6c5-4 8-9 8-16C52 15 44 6 32 6z"/><circle cx="23" cy="28" r="4" fill="#120c0a"/><circle cx="41" cy="28" r="4" fill="#120c0a"/><path d="M26 40h12l-2 6H28z" fill="#120c0a"/>',
  knife: '<path d="M14 46 L42 12 L50 18 L24 50 Z" fill="#d5dde4"/><path d="M12 44 L24 52 L20 56 L8 48 Z" fill="#3a2a1c"/>',
  pistol: '<path d="M10 28h34v8H28l-2 14h-8l1-14H10z" fill="#c5ced6"/><path d="M40 24h10v6H40z" fill="#8d949c"/>',
  rifle: '<path d="M6 30h46v6H34l-4 10h-8l2-10H6z" fill="#c4a15a"/><path d="M48 28h10v4H48z" fill="#8d949c"/>',
  armor: '<path d="M18 16h28l4 10v22l-8 8H22l-8-8V26z" fill="#8a7a58"/><path d="M24 22h16v18H24z" fill="#5c5344"/>',
  pack: '<path d="M18 20h28v30H18z" fill="#4d5a46"/><path d="M24 14h16v8H24z" fill="#3a4636"/><path d="M22 30h20v4H22z" fill="#c6b48a"/>',
  bandage: '<rect x="16" y="22" width="32" height="20" rx="3" fill="#efe6d6"/><path d="M30 22h4v20h-4z" fill="#c4493c"/>',
  cloth: '<path d="M16 20h32l-4 26H20z" fill="#d9cbb4"/>',
  tape: '<circle cx="32" cy="32" r="14" fill="#c6b48a"/><circle cx="32" cy="32" r="6" fill="#2a241c"/>',
  leather: '<path d="M18 18h28v28H18z" fill="#6a4630"/><path d="M22 24h8v6h-8z" fill="#8a6244"/>',
  wood: '<path d="M14 40 L28 16 L36 20 L22 44 Z" fill="#8a6232"/><path d="M28 42 L42 18 L50 22 L36 46 Z" fill="#6e4c28"/>',
  scrap: '<path d="M16 36 L28 16 L40 22 L48 40 L30 48 Z" fill="#8d949c"/>',
  fuel: '<path d="M22 14h16v8h6v28H18V22h4z" fill="#b23a2a"/><path d="M26 28h10v4H26z" fill="#f0d27a"/>',
  ammo: '<path d="M20 18h8v28h-8zM30 18h8v28h-8zM40 18h8v28h-8z" fill="#c6a56a"/>',
  rope: '<path d="M18 22c8-8 20-8 28 0M18 32c8-8 20-8 28 0M18 42c8-8 20-8 28 0" fill="none" stroke="#c6a56a" stroke-width="4"/>',
  powder: '<path d="M20 20h24l-4 28H24z" fill="#6a6258"/><circle cx="32" cy="34" r="4" fill="#2a241c"/>',
  battery: '<rect x="16" y="22" width="32" height="22" rx="2" fill="#3d4a38"/><rect x="28" y="16" width="8" height="8" fill="#8d949c"/>',
  tire: '<circle cx="32" cy="32" r="16" fill="none" stroke="#1a1a1a" stroke-width="8"/><circle cx="32" cy="32" r="6" fill="#8d949c"/>',
  plugs: '<path d="M28 12h8v16h6v8h-6v16h-8V36h-6v-8h6z" fill="#c5ced6"/>',
  belt: '<ellipse cx="32" cy="32" rx="16" ry="10" fill="none" stroke="#4a4038" stroke-width="6"/>',
  jerry: '<path d="M20 18h20l6 8v24H20z" fill="#a33b2b"/><path d="M26 12h8v8h-8z" fill="#8d949c"/>',
  scrapkit: '<rect x="16" y="22" width="32" height="22" rx="2" fill="#6d757c"/><path d="M24 18h16v6H24z" fill="#8d949c"/>',
  toolbox: '<rect x="14" y="24" width="36" height="22" rx="2" fill="#6a4a32"/><path d="M24 18h16v8H24z" fill="#8a6232"/>',
  sun: '<circle cx="32" cy="32" r="8" fill="#f0d27a"/><g stroke="#f0d27a" stroke-width="2"><path d="M32 8v8M32 48v8M8 32h8M48 32h8M14 14l6 6M44 44l6 6M50 14l-6 6M14 50l6-6"/></g>',
  moon: '<path d="M40 12a18 18 0 1 0 8 30 16 16 0 1 1-8-30z" fill="#d7e4f2"/>',
};

export function icon(name, cls = "") {
  const body = PATHS[name] || PATHS.scrap;
  return `<svg class="ico ${cls}" viewBox="0 0 64 64" aria-hidden="true">${body}</svg>`;
}

export function itemIcon(name) {
  const key = String(name || "").toLowerCase();
  if (key.includes("knife") || key.includes("bat")) return icon("knife");
  if (key.includes("pistol")) return icon("pistol");
  if (key.includes("rifle") || key.includes("ak")) return icon("rifle");
  if (key.includes("armor") || key.includes("jacket") || key.includes("kevlar") || key.includes("padded")) return icon("armor");
  if (key.includes("pack")) return icon("pack");
  if (key.includes("bandage") || key.includes("med")) return icon("bandage");
  if (key.includes("cloth")) return icon("cloth");
  if (key.includes("tape")) return icon("tape");
  if (key.includes("leather")) return icon("leather");
  if (key.includes("wood") || key.includes("board") || key.includes("camp")) return icon("wood");
  if (key.includes("scrap") || key.includes("nail")) return icon("scrap");
  if (key.includes("fuel")) return icon("fuel");
  if (key.includes("ammo") || key.includes("shell")) return icon("ammo");
  if (key.includes("rope")) return icon("rope");
  if (key.includes("powder")) return icon("powder");
  if (key.includes("battery")) return icon("battery");
  if (key.includes("tire")) return icon("tire");
  if (key.includes("plug")) return icon("plugs");
  if (key.includes("belt")) return icon("belt");
  if (key.includes("jerry")) return icon("jerry");
  if (key.includes("tool")) return icon("toolbox");
  return icon("scrap");
}

export function walkerArt() {
  return `<svg class="walker-art" viewBox="0 0 120 140" aria-hidden="true">
    <rect width="120" height="140" fill="#1a1612"/>
    <ellipse cx="60" cy="128" rx="36" ry="10" fill="#0c0b0a"/>
    <path d="M38 78c2 28 8 40 22 42 16-2 22-16 24-42-8 8-36 8-46 0z" fill="#3d4636"/>
    <path d="M34 70c4-28 16-42 26-42s24 14 28 42c-10 8-44 8-54 0z" fill="#6d7a62"/>
    <ellipse cx="48" cy="62" rx="5" ry="6" fill="#1a100c"/>
    <ellipse cx="74" cy="62" rx="5" ry="6" fill="#1a100c"/>
    <circle cx="48" cy="62" r="2" fill="#ff3b32"/>
    <circle cx="74" cy="62" r="2" fill="#ff3b32"/>
    <path d="M50 78c6 6 16 6 22 0" fill="none" stroke="#2a241c" stroke-width="2"/>
    <path d="M28 86c-8 10-6 24 2 28" fill="none" stroke="#6d7a62" stroke-width="8" stroke-linecap="round"/>
    <path d="M92 86c10 8 8 24-2 28" fill="none" stroke="#6d7a62" stroke-width="8" stroke-linecap="round"/>
  </svg>`;
}
