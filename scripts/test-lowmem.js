// The low phone budget, and going back into a game after Safari reloads the tab.
import { readFileSync } from 'node:fs';
import { fitPhoneSettings, sanitizeSettings } from '../client/ui/settingsstore.js';
import { recentGame } from '../client/net/lobby.js';

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' ' + detail}`);
}

const high = sanitizeSettings({ quality: 'ultra', renderScale: 1, grassDistance: 2 });
const fit = fitPhoneSettings(high);
check('a phone stays on low', fit.quality === 'low', fit.quality);
check('render scale stays full', fit.renderScale === 1, String(fit.renderScale));
check('grass is off', fit.grassDistance === 0, String(fit.grassDistance));
check('the old half scale is lifted', fitPhoneSettings({ quality: 'low', renderScale: 0.5, grassDistance: 0.2 }).renderScale === 1);
check('the island build leaves the city textures', readFileSync(new URL('../client/render/textures.js', import.meta.url), 'utf8').includes('mainland || !CITY_TEXTURES.has(name)'));
check('a phone decodes one recording at a time', readFileSync(new URL('../client/audio/samples.js', import.meta.url), 'utf8').includes('this.decoding.size >= 1'));
check('a phone does not also cache the session download', readFileSync(new URL('../client/audio/sessionpack.js', import.meta.url), 'utf8').includes('constrainedDevice()'));

const now = 1_000_000;
check('a bare address rejoins the recent game', recentGame({ code: 'XK83DH', name: 'admin', t: now - 5_000 }, '', now) === 'XK83DH');
check('the same game in the address rejoins', recentGame({ code: 'XK83DH', name: 'admin', t: now - 5_000 }, 'XK83DH', now) === 'XK83DH');
check('a different game in the address wins', recentGame({ code: 'XK83DH', name: 'admin', t: now - 5_000 }, 'AAAAAA', now) === '');
check('an old seat is not rejoined', recentGame({ code: 'XK83DH', name: 'admin', t: now - 90_000 }, '', now) === '');
check('a missing name is not rejoined', recentGame({ code: 'XK83DH', t: now }, '', now) === '');

process.exit(failed ? 1 : 0);
