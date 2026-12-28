// The calling cards (shared/pvp.js CARDS): the strip under a name on the kill cam and on the profile. Drawn here, all of them ours, and all of
// them moving: SVG whose parts are animated by the page's own style (ux-match.css .cc: on the compositor, nothing to load, and still for whoever
// has asked for less motion).
const W = 360, H = 72;
let uid = 0;
const many = (n, f) => Array.from({ length: n }, (_, k) => f(k)).join('');
const n1 = (v) => +v.toFixed(1);
// a repeatable scatter: the same card looks the same each time
const at = (k, m, q = 0) => { const v = Math.sin((k + 1) * 12.9898 + q * 78.233) * 43758.5453; return (v - Math.floor(v)) * m; };
// body: (id) => shapes. Its gradients: [name, x1, y1, x2, y2, stops...] or ['r', name, cx, cy, r, stops...]
const card = (name, grads, body) => () => {
  const u = `cc${++uid}`;
  const ref = (n) => `url(#${u}${n})`;
  const defs = grads.map(([kind, n, a, b, c, d, ...stops]) => {
    const list = (kind === 'r' ? [d, ...stops] : stops).map((s, i, l) => { const [col, off, op] = Array.isArray(s) ? s : [s]; return `<stop offset="${off ?? i / Math.max(1, l.length - 1)}" stop-color="${col}"${op === undefined ? '' : ` stop-opacity="${op}"`}/>`; }).join('');
    return kind === 'r' ? `<radialGradient id="${u}${n}" gradientUnits="userSpaceOnUse" cx="${a}" cy="${b}" r="${c}">${list}</radialGradient>` : `<linearGradient id="${u}${n}" x1="${a}" y1="${b}" x2="${c}" y2="${d}">${list}</linearGradient>`;
  }).join('');
  return `<svg class="cc cc-${name}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>${defs}</defs>${body(ref)}<rect class="cc-sheen" x="-90" y="-10" width="46" height="92" fill="#fff" opacity=".1" transform="skewX(-20)"/><path d="M0 0H360V72H0z" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="3"/></svg>`;
};
const anim = (cls, style, inner) => `<g class="${cls}" style="${style}">${inner}</g>`;
const box = (fill) => `<rect width="${W}" height="${H}" fill="${fill}"/>`;

// ---- what is drawn more than once
// a skull, 60 high about (0, 0), looking out of the card; jaw: its jaw goes by itself
const skull = (bone, dark, eye) => `<path fill="${bone}" stroke="${dark}" stroke-width="2.4" stroke-linejoin="round" d="M0-31C-19-31-29-18-28-3C-28 5-25 9-22 12L-21 20L-12 22H12L21 20L22 12C25 9 28 5 28-3C29-18 19-31 0-31Z"/>
<path fill="${dark}" d="M-21-5C-20-12-8-12-5-4C-4 4-9 8-14 7C-19 7-22 1-21-5ZM21-5C20-12 8-12 5-4C4 4 9 8 14 7C19 7 22 1 21-5ZM0 5L-4.500 13L-1 14L0 12L1 14L4.500 13Z"/><g class="cc-eye" fill="${eye}"><circle cx="-12.500" cy="-1" r="3.400"/><circle cx="12.500" cy="-1" r="3.400"/></g>
<path d="M-9-27L-5-19L-9-14L-6-9" fill="none" stroke="${dark}" stroke-width="1.600"/><path d="M-15 14L-9 16M15 14L9 16" stroke="${dark}" stroke-width="1.600"/>
<g class="cc-jaw"><path fill="${bone}" stroke="${dark}" stroke-width="2.200" stroke-linejoin="round" d="M-17 22L-14 34Q0 40 14 34L17 22Q0 28-17 22Z"/>${many(6, (k) => `<path d="M${-10 + k * 4} ${24 + (k === 0 || k === 5 ? -0.6 : 0.6)}v6" stroke="${dark}" stroke-width="1.500"/>`)}</g>${many(6, (k) => `<path d="M${-10 + k * 4} 16v6" stroke="${dark}" stroke-width="1.500"/>`)}`;
// a soldier from the side at the shot, his rifle to the left; about 150 wide from the muzzle at (0, 0)
const gunner = (ink, lit) => `<path fill="${ink}" d="M0-2H34V-5H44V-9H50V-5H60L62-13H78L80-6H98L104-3L128 2V14L108 10L98 9L92 24H83L86 9H70L64 22L56 20L60 8H34V2H0Z"/>
<path fill="${ink}" d="M96-8C94-24 106-33 119-31C133-30 139-20 137-9L141-6L136 0C146 5 154 16 160 44H86L84 30L70 26L56 20L60 10L74 14L92 16L104 8C100 4 97-1 96-8Z"/>
<path fill="none" stroke="${lit}" stroke-width="2" stroke-linecap="round" d="M97-13C98-25 108-30 119-29M62-13H78M2-2H33M104-3L126 1M96 16L108 10"/><path fill="${lit}" d="M97-12L108-11L107-7L97-7Z"/>`;
const heli = (c) => `<path fill="${c}" d="M0 10C2 2 12-2 24-2H46L92 4L98-8H104L102 10L60 14C54 22 44 24 30 24H16C6 24-1 18 0 10ZM10 28H46V30H10Z"/><path stroke="${c}" stroke-width="2" d="M18 24L16 29M38 23L40 29M31-2V-8"/>`;

const ART = [
  // Plain Steel: brushed plate, a cut being welded across it
  card('steel', [['l', 'a', 0, 0, 1, 1, '#1b242d', '#5d7485', '#2a3640'], ['r', 'g', 0, 0, 34, ['#fff', 0, 1], ['#9fe0ff', 0.25, 0.8], ['#3aa0ff', 1, 0]]], (r) => box(r('a')) + many(40, (k) => `<path d="M${n1(at(k, 330))} ${n1(at(k, 72, 1))}h${n1(30 + at(k, 90, 2))}" stroke="#fff" stroke-width=".7" opacity="${n1(0.05 + at(k, 0.18, 3)) || 0.05}"/>`)
    + many(4, (k) => `<g transform="translate(${14 + (k % 2) * 332} ${12 + (k >> 1) * 48})"><circle r="5" fill="#1a222a"/><circle r="3.600" fill="#8fa6b5"/><path d="M-2.600 0H2.600" stroke="#1a222a" stroke-width="1.200"/></g>`)
    + '<path d="M30 40L120 34L210 41L330 33" fill="none" stroke="#0c1116" stroke-width="5"/><path class="cc-weld" pathLength="100" d="M30 40L120 34L210 41L330 33" fill="none" stroke="#ffb45c" stroke-width="2.600"/>'
    + anim('cc-torch', '', `<circle r="34" fill="${r('g')}"/>` + many(9, (k) => `<path class="cc-spark" style="--a:${k * 40 + 10}deg;animation-delay:${-k * 0.09}s" d="M4 0h9" stroke="#ffe1a6" stroke-width="1.600" stroke-linecap="round"/>`))),
  // Tracer: a machine gun at night, its rounds going out across the card
  card('tracer', [['l', 'a', 0, 0, 1, 0, '#3a1206', '#0a0b12', '#141a2c'], ['r', 'g', 210, 34, 70, ['#fff2c0', 0, 1], ['#ff9a2e', 0.3, 0.75], ['#ff4a00', 1, 0]]], (r) => box(r('a')) + many(18, (k) => `<path d="M${k * 22 - 8} 72v${-n1(6 + at(k, 18))}h${n1(10 + at(k, 12, 1))}V72z" fill="#07080c"/>`)
    + anim('cc-flash', '', `<circle cx="210" cy="34" r="70" fill="${r('g')}"/><path transform="translate(210 34)" fill="#fff6d6" d="M4 0L-10-5L-22-18L-19-4L-52 0L-19 4L-24 17L-10 5Z"/>`)
    + many(5, (k) => `<path class="cc-round" style="animation-delay:${-k * 0.17}s" d="M196 ${30 + (k % 3) * 3}h-46" stroke="${k % 2 ? '#ffd36a' : '#ff8d3a'}" stroke-width="2.600" stroke-linecap="round"/>`)
    + `<g transform="translate(214 35)">${anim('cc-kick', '', gunner('#05060a', '#ff9d3c'))}</g>`
    + many(6, (k) => `<rect class="cc-brass" style="animation-delay:${-k * 0.14}s" x="282" y="18" width="7" height="2.600" rx="1" fill="#f3c04c"/>`)),
  // Red Line: a sight coming to rest on somebody running
  card('redline', [['l', 'a', 0, 0, 1, 0, '#efe8d8', '#d7cbb2'], ['l', 'b', 0, 0, 0, 1, '#c8201c', '#7d0f12']], (r) => box(r('a')) + many(70, (k) => `<circle cx="${n1(at(k, 360))}" cy="${n1(at(k, 72, 1))}" r="${n1(0.6 + at(k, 1.6, 2))}" fill="#8d8068" opacity=".35"/>`)
    + `<path d="M-10 72L70 0H150L60 72z" fill="${r('b')}"/><path d="M84 72L172 0h12L98 72z" fill="${r('b')}" opacity=".7"/>`
    + many(6, (k) => `<path class="cc-dash" style="animation-delay:${-k * 0.13}s" d="M150 ${14 + k * 9}h${26 + (k % 3) * 14}" stroke="#17181a" stroke-width="2.400" stroke-linecap="round"/>`)
    + `<g transform="translate(262 38)"><g class="cc-run"><path fill="#17181a" d="M8-26a6 6 0 1 1 .1 0ZM-2-15L10-19L18-10L28-7L27-3L15-5L11-10L8 1L18 9L15 25L10 25L12 12L0 5L-8 14L-23 15L-23 10L-11 9L-4-3L-3-10L-10-4L-15-10Z"/></g></g>`
    + `<g class="cc-aim"><g fill="none" stroke="#e0251f" stroke-width="2.600"><circle r="25"/><circle r="3" fill="#e0251f"/><path d="M-36 0H-12M36 0H12M0-34V-12M0 34V12"/></g></g>`),
  // Short Final: a helicopter coming in low over a burning tree line
  card('final', [['l', 'a', 0, 0, 0, 1, '#1d1238', '#a2314a', '#ff9a3c'], ['r', 's', 92, 52, 60, ['#fff3bf', 0, 1], ['#ffb44a', 0.35, 1], ['#ff6a2a', 1, 0]]], (r) => box(r('a')) + `<circle cx="92" cy="52" r="60" fill="${r('s')}"/><circle class="cc-sun" cx="92" cy="50" r="22" fill="#fff0b8"/>`
    + many(5, (k) => `<path class="cc-drift" style="animation-duration:${14 + k * 5}s;animation-delay:${-k * 6}s" d="M0 ${10 + k * 8}q30-7 62 0q24-5 50 2H0z" fill="#ffd2a1" opacity=".2"/>`)
    + `<path d="M0 72V56${many(37, (k) => `L${k * 10 + 5} ${n1(46 + at(k, 9))}L${k * 10 + 10} 58`)}V72z" fill="#160b18"/>`
    + `<g class="cc-hover"><g transform="translate(196 30) scale(1.150)">${heli('#0d0912')}<g class="cc-rotor"><path d="M-34-8H96" stroke="#0d0912" stroke-width="2.600"/></g><circle class="cc-blink" cx="101" cy="-8" r="2.200" fill="#ff3b30"/><path d="M4 14L-70 44L-40 52z" fill="#fff4c2" opacity=".22"/></g></g>`
    + many(12, (k) => `<circle class="cc-ember" style="animation-delay:${-n1(at(k, 4))}s" cx="${n1(at(k, 360, 2))}" cy="64" r="${n1(0.8 + at(k, 1.2, 3))}" fill="#ffcf6b"/>`)),
  // Keep Clear: hazard tape running past, a charge counting down
  card('clear', [['l', 'a', 0, 0, 0, 1, '#23262b', '#0e1013'], ['r', 'g', 300, 36, 60, ['#ff3a2a', 0, 0.9], ['#ff3a2a', 1, 0]]], (r) => box(r('a')) + ['0', '56'].map((y, q) => `<g transform="translate(0 ${y})"><path d="M0 0H360V16H0z" fill="#f2b91d"/><g class="cc-tape${q ? ' back' : ''}">${many(19, (k) => `<path d="M${k * 24 - 48} 16L${k * 24 - 34} 0h12L${k * 24 - 36} 16z" fill="#14161a"/>`)}</g></g>`).join('')
    + `<g class="cc-pulse"><circle cx="300" cy="36" r="60" fill="${r('g')}"/></g><g transform="translate(262 20)"><rect width="76" height="32" rx="3" fill="#0a0b0d" stroke="#5c636d" stroke-width="2"/>${['0', '0', '0', '3'].map((d, k) => `<text x="${10 + k * 15 + (k > 1 ? 4 : 0)}" y="25" font-family="ui-monospace,Consolas,monospace" font-weight="700" font-size="22" fill="#ff4133">${k === 3 ? '<tspan class="cc-n3">3</tspan>' : d}</text>`).join('')}<text x="37.500" y="23" font-size="18" fill="#ff4133" class="cc-blink">:</text></g>`
    + '<g transform="translate(92 36)"><path d="M0-17L20 17H-20Z" fill="#f2b91d" stroke="#f2b91d" stroke-width="4" stroke-linejoin="round"/><path d="M-2.600-7H2.600L1.600 6H-1.600ZM-2.200 9H2.200V13H-2.200Z" fill="#14161a"/></g><path d="M126 28H236M126 36H206M126 44H222" stroke="#5c636d" stroke-width="3"/>'),
  // Night Shift: rain on a city, lightning, somebody on the roof with a rifle
  card('night', [['l', 'a', 0, 0, 0, 1, '#0a0f24', '#263061', '#5b3f86'], ['r', 'm', 74, 20, 30, ['#f4f7ff', 0, 1], ['#a9b8ff', 0.4, 0.5], ['#a9b8ff', 1, 0]]], (r) => box(r('a')) + `<circle cx="74" cy="20" r="30" fill="${r('m')}"/><circle cx="74" cy="20" r="10" fill="#f4f7ff"/>`
    + `<g class="cc-bolt"><path d="M0 0H360V72H0z" fill="#cfd8ff" opacity=".35"/><path d="M214-4L200 20L212 21L190 52L222 16L208 15L226-4z" fill="#fff"/></g>`
    + many(17, (k) => { const h = n1(16 + at(k, 36)); return `<path d="M${k * 22 - 4} 72V${72 - h}h20V72z" fill="${k % 2 ? '#080c1c' : '#0c1228'}"/>` + many(5, (q) => (at(k * 5 + q, 1, 4) > 0.45 ? `<rect class="${at(k + q, 1, 6) > 0.7 ? 'cc-win' : ''}" style="animation-delay:${-n1(at(k + q, 7))}s" x="${k * 22 + (q % 2) * 8}" y="${n1(76 - h + (q >> 1) * 8)}" width="4" height="4" fill="#ffd778"/>` : '')); })
    + '<g transform="translate(262 25)"><path fill="#04060f" d="M-30 47V21H70V47zM-26 16L6 10L8 7H20L28 4C28-4 38-6 42 0L43 6L60 14L66 21H-2L6 14L-26 19z"/><circle class="cc-blink" cx="-27" cy="17" r="2" fill="#ff4a4a"/></g>'
    + `<g class="cc-rain">${many(46, (k) => `<path d="M${n1(at(k, 400))} ${n1(at(k, 144, 1) - 72)}l-3 11" stroke="#b9c8ff" stroke-width=".9" opacity=".5"/>`)}</g>`),
  // Checkered: the flag, in the wind, and a rider going by it
  card('checks', [['l', 'a', 0, 0, 1, 0, '#0c0d0f', '#2b2f35'], ['l', 'f', 0, 0, 1, 0, ['#0c0d0f', 0, 1], ['#0c0d0f', 0.35, 0], ['#0c0d0f', 1, 0]]], (r) => box(r('a')) + many(26, (c) => `<g class="cc-wave" style="animation-delay:${n1(-c * 0.09)}s">${many(8, (q) => `<rect x="${c * 14}" y="${q * 12 - 12}" width="14.400" height="12.400" fill="${(q + c) % 2 ? '#101113' : '#f1eee6'}"/>`)}</g>`) + `<rect width="360" height="72" fill="${r('f')}"/>`
    + many(6, (k) => `<path class="cc-dash" style="animation-delay:${-k * 0.11}s" d="M60 ${20 + k * 8}h${40 + (k % 3) * 20}" stroke="#ff5a2b" stroke-width="2" stroke-linecap="round"/>`)
    + '<g class="cc-ride"><g transform="translate(150 40)"><g fill="none" stroke="#08090a" stroke-width="6"><circle cx="-30" cy="14" r="13"/><circle cx="34" cy="14" r="13"/></g><g class="cc-spin"><path d="M-30 5V23M-39 14H-21" stroke="#ff5a2b" stroke-width="2"/></g><path fill="#ff5a2b" d="M-46-4L-20-6L-8 0L12-4L22-12L28-10L34 12L30 12L22 0L10 14H-12L-28 6Z"/><path fill="#08090a" d="M-16-6L-8-20L8-26C6-34 14-39 21-36C27-34 27-27 23-24L14-20L24-13L22-9L8-14L2-8L6 6L0 8L-10 0Z"/><path fill="#7ad7ff" d="M17-34L26-31L24-27L16-29Z"/></g></g>'),
  // Still Beating: a heart kept going, a hand's breadth from stopping
  card('heart', [['l', 'a', 0, 0, 1, 0, '#04140f', '#0d4a3a', '#04140f'], ['r', 'g', 284, 36, 58, ['#ff4d5e', 0, 0.85], ['#ff4d5e', 1, 0]], ['r', 'h', 278, 28, 32, '#ff9aa0', '#d31f38', '#6d0718']], (r) => box(r('a')) + many(19, (k) => `<path d="M${k * 20} 0V72" stroke="#3affc0" stroke-width=".6" opacity=".16"/>`) + many(4, (k) => `<path d="M0 ${k * 20 + 6}H360" stroke="#3affc0" stroke-width=".6" opacity=".16"/>`)
    + '<path class="cc-ecg" pathLength="100" d="M-4 40H48L56 34L64 40H78L84 46L94 8L106 66L114 34L120 40H160L168 34L176 40H190L196 46L206 8L218 66L226 34L232 40H366" fill="none" stroke="#7dffd4" stroke-width="3" stroke-linejoin="round"/>'
    + `<circle class="cc-pulse beat" cx="284" cy="36" r="58" fill="${r('g')}"/><g transform="translate(284 36)"><g class="cc-beat"><path fill="${r('h').replace('278', '0')}" transform="translate(-284 -36)" d="M284 62C262 46 254 36 256 25C258 13 274 11 284 23C294 11 310 13 312 25C314 36 306 46 284 62Z" stroke="#2a0208" stroke-width="2.600"/><path d="M-19-9C-18-16-11-18-6-14" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" opacity=".7"/><path d="M-26 6L-10 2L-14 12L4 4L0 16L18 6" fill="none" stroke="#2a0208" stroke-width="2"/></g></g>`),
  // Flashpoint: a skull coming up out of the fire
  card('flash', [['l', 'a', 0, 0, 0, 1, '#1a0302', '#7a1206', '#ff7a1a'], ['r', 'g', 180, 44, 130, ['#ffe08a', 0, 0.95], ['#ff7a1a', 0.4, 0.6], ['#ff3a00', 1, 0]]], (r) => box(r('a')) + `<g class="cc-rays">${many(16, (k) => { const a = k * 0.3927; return `<path d="M180 38L${n1(180 + Math.cos(a) * 320)} ${n1(38 + Math.sin(a) * 320)}L${n1(180 + Math.cos(a + 0.17) * 320)} ${n1(38 + Math.sin(a + 0.17) * 320)}z" fill="#ffb03a" opacity=".22"/>`; })}</g><circle class="cc-pulse" cx="180" cy="44" r="130" fill="${r('g')}"/>`
    + many(15, (k) => `<path class="cc-flame" style="animation-delay:${-n1(at(k, 1.4))}s;transform-origin:${k * 26 + 4}px 76px" d="M${k * 26 - 16} 78C${k * 26 - 20} 56 ${k * 26 - 2} 54 ${k * 26} ${n1(18 + at(k, 26))}C${k * 26 + 8} 44 ${k * 26 + 26} 52 ${k * 26 + 22} 78z" fill="${['#ff5a12', '#ff8d1f', '#d62c08'][k % 3]}" opacity=".85"/>`)
    + `<g transform="translate(180 34) scale(.980)"><g class="cc-laugh">${skull('#ffe9c4', '#2b0703', '#ff3a10')}</g></g>`
    + many(9, (k) => `<path class="cc-flame" style="animation-delay:${-n1(at(k, 1.1, 3))}s;transform-origin:${k * 46 - 4}px 80px" d="M${k * 46 - 26} 80C${k * 46 - 28} 68 ${k * 46 - 10} 64 ${k * 46 - 4} ${n1(44 + at(k, 14, 2))}C${k * 46 + 4} 62 ${k * 46 + 20} 68 ${k * 46 + 18} 80z" fill="#ffc53a"/>`)
    + many(16, (k) => `<circle class="cc-ember" style="animation-delay:${-n1(at(k, 4))}s" cx="${n1(at(k, 360, 2))}" cy="66" r="${n1(0.8 + at(k, 1.4, 3))}" fill="#ffe08a"/>`)),
  // High Command: the reaper in gold and violet, his lantern swinging, the blade coming round
  card('command', [['l', 'a', 0, 0, 1, 0, '#0b0716', '#3b1c6b', '#120a24'], ['r', 'm', 150, 26, 60, ['#fff1c2', 0, 1], ['#ffcf5a', 0.3, 0.7], ['#ffcf5a', 1, 0]], ['r', 'l', 0, 0, 34, ['#fff', 0, 1], ['#ffd257', 0.25, 0.9], ['#ff9d1e', 1, 0]]], (r) => box(r('a')) + `<circle cx="150" cy="26" r="60" fill="${r('m')}"/><circle cx="150" cy="26" r="24" fill="#ffe9ae"/>`
    + many(4, (k) => `<path class="cc-drift" style="animation-duration:${16 + k * 6}s;animation-delay:${-k * 7}s" d="M0 ${30 + k * 10}q40-10 84 0q30-8 70 3H0z" fill="#c9a6ff" opacity=".18"/>`)
    + `<path d="M0 72V62L22 58V46h6v12l30 2V50h-4v-4h4v-4h4v4h4v4h-4v12l40-4 40 6V46q6-8 12 0v18l60-4 146 4V72z" fill="#07040f"/>`
    + `<g class="cc-scythe"><path d="M196 74L238-6" stroke="#2a1a10" stroke-width="5"/><path d="M196 74L238-6" stroke="#8a5a22" stroke-width="1.600"/><path d="M240-8C206-16 172-4 156 24C182 6 208 4 236 8z" fill="#e8eef7" stroke="#0a0614" stroke-width="2"/><path class="cc-glint" d="M160 21C182 4 208 1 235 4" fill="none" stroke="#fff" stroke-width="2.600" pathLength="100"/></g>`
    + `<g transform="translate(270 38)"><path fill="#090513" stroke="#6b3fb0" stroke-width="1.600" d="M0-38C-22-38-31-20-30-2C-36 10-50 18-58 40H62C54 16 38 10 31-2C32-20 22-38 0-38Z"/><g transform="translate(0 -4) scale(.660)">${skull('#efe3c6', '#0a0614', '#ffc22e')}</g><path fill="none" stroke="#ffcf5a" stroke-width="1.600" d="M-24-6C-25-22-16-33 0-33C16-33 25-22 24-6"/></g>`
    + `<g class="cc-lamp" style="transform-origin:334px 18px"><path d="M334 18V30" stroke="#8a5a22" stroke-width="2"/><g transform="translate(334 42)"><circle class="cc-pulse" r="34" fill="${r('l')}"/><path d="M-7-12H7L9 10H-9Z" fill="#ffd257" stroke="#3a220a" stroke-width="2.400"/><path d="M0-12V10" stroke="#3a220a" stroke-width="1.400"/></g></g>`),
];
export const cardArt = (k) => (ART[k] || ART[0])();
