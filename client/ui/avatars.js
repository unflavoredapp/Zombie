// The profile pictures and the borders round them (shared/pvp.js PICS, BORDERS), on somebody's calling card (ui/match.js _card) and on the profile. All of
// them drawn here, 64 x 64; the borders of the later ones move (ux-match.css .pf).
const INK = '#0b0d10';
let uid = 0;
const bg = (a, b) => (u) => `<defs><radialGradient id="${u}" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="64" height="64" fill="url(#${u})"/>`;
const S = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;
const both = (d) => d + `<g transform="translate(64 0) scale(-1 1)">${d}</g>`;
const shoulders = (c) => `<path d="M2 66C4 52 16 49 25 47H39C48 49 60 52 62 66Z" fill="${c}" ${S}/>`;

const PIC = [
  // Rifleman
  [bg('#8fa06a', '#2f3b22'), shoulders('#59663c') + `<path d="M20 26H44V38C44 47 38 51 32 51S20 47 20 38Z" fill="#d9a06d" ${S}/><path d="M12 28C10 12 20 6 32 6S54 12 52 28L48 31H16Z" fill="#6c7a46" ${S}/><path d="M16 31H48L46 25H18Z" fill="#4c5830"/><path d="M19 32H45V38C40 42 35 40 32 37C29 40 24 42 19 38Z" fill="#14181d" ${S}/><path d="M22 34L28 34" stroke="#9fd0ff" stroke-width="2"/><path d="M27 46H37" ${S}/><path d="M20 38L22 48M44 38L42 48" stroke="#2a3118" stroke-width="2.500"/>`],
  // Gas Mask
  [bg('#c9d34a', '#3c4a12'), shoulders('#2c3026') + `<path d="M13 50C6 34 8 6 32 6S58 34 51 50Z" fill="#3b4034" ${S}/><path d="M17 26C17 18 24 15 32 15S47 18 47 26C47 38 42 48 32 48S17 38 17 26Z" fill="#23271f" ${S}/>` + both(`<circle cx="24" cy="28" r="7" fill="#ffb63d" ${S}/><path d="M20 26A5 5 0 0 1 25 23" fill="none" stroke="#fff3c9" stroke-width="2"/>`) + `<circle cx="32" cy="46" r="9" fill="#60685a" ${S}/><path d="M27 43H37M26 46.500H38M27 50H37" stroke="${INK}" stroke-width="1.800"/>`],
  // Pilot
  [bg('#7fc4ff', '#1b3a6b'), shoulders('#49573f') + `<path d="M12 34C10 14 19 6 32 6S54 14 52 34L46 46H18Z" fill="#e8e6df" ${S}/><path d="M29 6.500H35V20H29Z" fill="#e0413a"/><path d="M15 22C22 17 42 17 49 22V32C44 37 20 37 15 32Z" fill="#17202c" ${S}/><path d="M19 25C26 21 34 21 40 22" fill="none" stroke="#7ad7ff" stroke-width="2.500"/><path d="M22 36H42L39 52H25Z" fill="#3a4148" ${S}/><path d="M32 52V64" stroke="${INK}" stroke-width="6"/><path d="M32 52V64" stroke="#59636d" stroke-width="3"/>`],
  // Skull
  [bg('#ff6a4a', '#4a0a08'), `<path d="M32 7C16 7 9 18 10 31C10 38 14 41 16 43L17 50H47L48 43C50 41 54 38 54 31C55 18 48 7 32 7Z" fill="#f3ead6" ${S}/>` + both('<path d="M16 31C17 24 27 24 28 31C29 38 25 40 21 40S15 37 16 31Z" fill="#0b0d10"/><circle cx="22.500" cy="33" r="2.500" fill="#ff4a2a"/>') + `<path d="M32 38L28 45H36Z" fill="${INK}"/><path d="M19 50H45L42 59Q32 62 22 59Z" fill="#e2d6bc" ${S}/><path d="M24 48V58M29 49V59M35 49V59M40 48V58" stroke="${INK}" stroke-width="1.800"/>`],
  // Wolf
  [bg('#b7c6d6', '#26303e'), `<path d="M8 6L22 18H42L56 6L54 34L46 48L32 60L18 48L10 34Z" fill="#6d7a89" ${S}/>` + both('<path d="M11 12L19 21L13 28Z" fill="#33404e"/><path d="M14 34L28 38L26 52L18 46Z" fill="#dfe6ec"/><path d="M17 31L27 35L25 38L18 36Z" fill="#ffc42e" stroke="#0b0d10" stroke-width="1.500"/>') + `<path d="M28 38H36L38 50L32 57L26 50Z" fill="#eef2f5" ${S}/><path d="M28 47H36L32 52Z" fill="${INK}"/><path d="M32 18V32" stroke="#33404e" stroke-width="3"/>`],
  // Shade
  [bg('#8a5cff', '#160b2e'), `<path d="M4 66C6 44 8 6 32 5S58 44 60 66Z" fill="#1c1430" ${S}/><path d="M16 50C13 28 20 14 32 14S51 28 48 50C42 58 22 58 16 50Z" fill="#07050d"/>` + both('<path d="M19 32L30 36L28 40C24 40 20 37 19 32Z" fill="#c9a6ff"/>') + '<path d="M18 48C24 42 40 42 46 48" fill="none" stroke="#5e3fb0" stroke-width="2"/><path d="M32 5C24 12 14 20 13 44" fill="none" stroke="#5e3fb0" stroke-width="1.600"/>'],
  // Drone
  [bg('#ff9a3c', '#3a1a08'), shoulders('#2b333c') + `<path d="M32 4V12" ${S}/><circle cx="32" cy="5" r="3" fill="#ff4133" ${S}/><path d="M12 18L20 11H44L52 18V42L44 51H20L12 42Z" fill="#aab6c2" ${S}/><path d="M12 24H6V36H12M52 24H58V36H52" fill="#69757f" ${S}/><path d="M17 23H47V34H17Z" fill="#10161c" ${S}/><path d="M20 28.500H44" stroke="#ff4133" stroke-width="4"/><circle class="pf-scan" cx="24" cy="28.500" r="3" fill="#ffd9d0"/><path d="M23 40V46M28 40V46M32 40V46M36 40V46M41 40V46" stroke="${INK}" stroke-width="2.400"/>`],
  // Oni
  [bg('#f7e3c4', '#8a5a3a'), both(`<path d="M20 18C10 16 6 8 9 2C13 9 20 10 26 13Z" fill="#f3ead6" ${S}/>`) + `<path d="M13 22C16 12 48 12 51 22L54 38L44 56L32 61L20 56L10 38Z" fill="#c8201c" ${S}/>` + both('<path d="M14 27L29 34L27 40L18 37Z" fill="#ffd23e" stroke="#0b0d10" stroke-width="2"/><path d="M13 22L30 29" stroke="#0b0d10" stroke-width="4"/><path d="M22 49L25 41L28 48Z" fill="#fff" stroke="#0b0d10" stroke-width="1.500"/>') + `<path d="M19 48C24 45 40 45 45 48L41 55H23Z" fill="#2a0506" ${S}/><path d="M23 48.500H41" stroke="#fff" stroke-width="3" stroke-dasharray="3.500 1"/><path d="M28 38L32 42L36 38" fill="none" ${S}/>`],
  // Raven
  [bg('#cfd6de', '#5b6672'), `<path d="M4 66C2 40 14 8 36 9C48 10 53 18 52 27L62 38L46 38C46 48 52 56 54 66Z" fill="#14181f" ${S}/><path d="M48 22L63 38L44 37C42 30 44 25 48 22Z" fill="#e0a72e" ${S}/><circle cx="38" cy="23" r="5" fill="#ff3b30" ${S}/><circle cx="38" cy="23" r="1.800" fill="${INK}"/><path d="M14 40L22 36M12 50L24 44M14 60L28 52" stroke="#4a5666" stroke-width="2.500" stroke-linecap="round"/>`],
  // Diver
  [bg('#33d6c0', '#06343d'), `<path d="M6 66C8 54 16 50 32 50S56 54 58 66Z" fill="#8a5a22" ${S}/><circle cx="32" cy="30" r="24" fill="#d99a3a" ${S}/><circle cx="32" cy="31" r="14.500" fill="#0a2a33" ${S}/><path d="M24 24A11 11 0 0 1 34 21" fill="none" stroke="#9ff5ea" stroke-width="3" stroke-linecap="round"/><path d="M18 31H46M32 17V45" stroke="#8a5a22" stroke-width="3"/><circle cx="8" cy="30" r="4.500" fill="#b77b26" ${S}/><circle cx="56" cy="30" r="4.500" fill="#b77b26" ${S}/>`],
  // Tiger
  [bg('#ffe08a', '#a8480c'), both(`<circle cx="13" cy="14" r="8" fill="#f08a24" ${S}/>`) + `<path d="M32 9C48 9 56 20 55 33C54 48 44 58 32 58S10 48 9 33C8 20 16 9 32 9Z" fill="#f08a24" ${S}/>` + both('<path d="M12 44C18 38 28 40 30 46C29 54 24 56 20 54C16 52 13 49 12 44Z" fill="#fff4e0"/><path d="M10 28L19 31M10 36L18 37M22 11L25 20" stroke="#0b0d10" stroke-width="3.500" stroke-linecap="round"/><path d="M17 27C21 24 27 26 28 31C23 34 19 32 17 27Z" fill="#c6ff5a" stroke="#0b0d10" stroke-width="2"/><circle cx="23.500" cy="29" r="1.700" fill="#0b0d10"/>') + `<path d="M32 9V20" stroke="${INK}" stroke-width="3.500" stroke-linecap="round"/><path d="M27 39H37L32 45Z" fill="#e0526a" ${S}/><path d="M32 45V49M24 50Q32 56 40 50" fill="none" ${S}/>`],
  // Kingpin
  [bg('#ffe48a', '#5a3b06'), `<path d="M10 22L8 3L20 12L32 1L44 12L56 3L54 22Z" fill="#ffc62e" ${S}/><path d="M10 22H54V17H10Z" fill="#c8201c"/><path d="M32 20C17 20 12 28 13 38C13 44 17 46 18 48L19 54H45L46 48C47 46 51 44 51 38C52 28 47 20 32 20Z" fill="#fff6df" ${S}/>` + both('<path d="M18 38C19 31 28 31 29 38C30 44 26 46 23 46S17 43 18 38Z" fill="#0b0d10"/>') + `<path d="M32 43L28.500 49H35.500Z" fill="${INK}"/><path d="M21 54H43L40 62H24Z" fill="#fff6df" ${S}/><path d="M27 53V61M32 53V62M37 53V61" stroke="${INK}" stroke-width="1.800"/><rect x="30" y="54.500" width="4.500" height="6" fill="#ffc62e" stroke="${INK}" stroke-width="1"/>`],
];
// the borders: what goes over the picture's edge
const line = (c, w, more = '') => `<rect x="${w / 2}" y="${w / 2}" width="${64 - w}" height="${64 - w}" fill="none" stroke="${c}" stroke-width="${w}" ${more}/>`;
const corners = (c, d) => [0, 90, 180, 270].map((a) => `<g transform="rotate(${a} 32 32)" fill="${c}" stroke="${INK}" stroke-width="1">${d}</g>`).join('');
const EDGE = [
  () => line('#3b434d', 3),
  () => line('#7d868f', 4) + corners('#c9d0d6', '<path d="M0 0H15L11 4H4V11L0 15Z"/>'),
  () => line('#4d5a35', 6) + `<g>${line('#a9b46a', 3, 'stroke-dasharray="7 5" stroke-dashoffset="2"')}</g>`,
  () => line('#14161a', 6) + line('#f2b91d', 6, 'stroke-dasharray="6 6"').replace('<rect', '<rect class="pf-march"') + line(INK, 1),
  () => line('#7a4a1e', 6) + line('#e0a15a', 2) + corners('#e0a15a', '<path d="M0 0H12V3L7 7L3 12H0Z"/><circle cx="5" cy="5" r="2" fill="#5a3110"/>'),
  () => line('#0a2a33', 5) + `<g class="pf-glow">${line('#2ff3e0', 3)}</g>`,
  () => line('#aeb9c4', 6) + line('#f4f8fb', 1.600) + corners('#f4f8fb', '<path d="M-2-2H16L12 3L6 5L5 6L3 12L-2 16Z"/>'),
  () => line('#5a0a08', 6) + `<g class="pf-glow">${line('#ff4a1e', 3)}</g>` + corners('#ff8d1f', '<path class="pf-lick" d="M0 0H20C14 2 14 6 9 5C9 9 6 9 5 9C6 14 2 14 0 20Z"/>'),
  () => line('#8a5d08', 7) + line('#ffd23e', 4) + line('#fff3b8', 1) + corners('#ffd23e', '<path d="M-1-1H18L14 4L9 5L5 9L4 14L-1 18Z"/><circle cx="5.500" cy="5.500" r="2.600" fill="#c8201c"/>') + '<rect class="pf-run" x="2" y="2" width="60" height="60" fill="none" stroke="#fff" stroke-width="3" pathLength="100" stroke-dasharray="10 90"/>',
  () => line('#1b0b36', 7) + '<rect class="pf-run two" x="3" y="3" width="58" height="58" fill="none" stroke="#b06bff" stroke-width="5" pathLength="100" stroke-dasharray="30 20"/><rect class="pf-run" x="3" y="3" width="58" height="58" fill="none" stroke="#ffe08a" stroke-width="2.500" pathLength="100" stroke-dasharray="8 42"/>' + corners('#ffcf5a', '<path d="M-1-1H17L12 4L7 5L5 7L4 12L-1 17Z"/>'),
];
export const picArt = (k) => {
  const [back, body] = PIC[k] || PIC[0];
  return `<svg class="pf" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${back(`pf${++uid}`)}${body}</svg>`;
};
export const borderArt = (k) => `<svg class="pf" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${(EDGE[k] || EDGE[0])()}</svg>`;
