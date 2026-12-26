// Session pack: each recording is downloaded once and the bytes stay for the page.
import { resetSessionPack, sessionBytes, sessionProgress, startSessionPack, whenSessionAssets } from '../client/audio/sessionpack.js';

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' ' + detail}`);
}

const hits = new Map();
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  hits.set(url, (hits.get(url) || 0) + 1);
  if (url === 'missing') return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0), clone() { return this; } };
  const body = new TextEncoder().encode(String(url));
  return { ok: true, status: 200, arrayBuffer: async () => body.buffer, clone() { return this; } };
};

resetSessionPack();
startSessionPack(['a.ogg', 'b.ogg', 'a.ogg']);
const ready = await whenSessionAssets(2000);
check('the pack finishes', ready);
check('each file is fetched once', hits.get('a.ogg') === 1 && hits.get('b.ogg') === 1, JSON.stringify([...hits]));
const again = await sessionBytes('a.ogg');
check('a second read does not fetch again', hits.get('a.ogg') === 1);
check('the bytes stay for the session', new TextDecoder().decode(again) === 'a.ogg');
check('progress counts every file', sessionProgress().done === 2 && sessionProgress().total === 2, JSON.stringify(sessionProgress()));

const missing = await sessionBytes('missing');
check('a missing file settles as empty', missing === null);
check('a missing file is not fetched twice', (await sessionBytes('missing')) === null && hits.get('missing') === 1);

globalThis.fetch = realFetch;
process.exit(failed ? 1 : 0);
