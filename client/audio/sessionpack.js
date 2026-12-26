// Recordings are downloaded once, when the page opens, and the compressed bytes stay for the session.
// Play then reads those bytes. It does not fetch them again, and a phone does not decode the bank up front:
// that decode is what used to push Safari over its memory limit a few seconds after Join.
import { constrainedDevice } from '../game/lowmem.js';

const FETCH_CONCURRENCY = 3;
const CACHE = 'stn-session-audio';

const held = new Map(); // url -> ArrayBuffer
const jobs = new Map(); // url -> Promise<ArrayBuffer|null>
let listed = [];
let settled = 0;

async function openCache() {
  try {
    // A phone already keeps the compressed bytes. Writing the same files into the Cache API doubles that
    // peak while the splash is up, and iOS counts it against the page.
    if (constrainedDevice() || typeof caches === 'undefined') return null;
    return await caches.open(CACHE);
  } catch {
    return null;
  }
}

async function downloadOne(url) {
  const cache = await openCache();
  let res = null;
  if (cache) {
    try {
      res = await cache.match(url);
    } catch {
      res = null;
    }
  }
  if (!res) {
    res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    if (cache) {
      try {
        await cache.put(url, res.clone());
      } catch {}
    }
  }
  const buf = await res.arrayBuffer();
  held.set(url, buf);
  return buf;
}

function job(url) {
  if (jobs.has(url)) return jobs.get(url);
  const p = downloadOne(url).then(
    (buf) => {
      settled++;
      return buf;
    },
    () => {
      settled++;
      return null;
    },
  );
  jobs.set(url, p);
  return p;
}

async function run(urls) {
  let i = 0;
  const worker = async () => {
    while (i < urls.length) {
      const url = urls[i++];
      await job(url);
    }
  };
  const n = Math.min(FETCH_CONCURRENCY, urls.length);
  await Promise.all(Array.from({ length: n }, worker));
}

/** Begin the session download. Later calls add any url that was not in the first list. */
export function startSessionPack(urls = listed) {
  const add = [...new Set((urls || []).filter(Boolean))];
  for (const url of add) if (!listed.includes(url)) listed.push(url);
  if (listed.length) run(listed.filter((url) => !jobs.has(url)));
  return whenSessionAssets(0);
}

export function sessionProgress() {
  return { done: Math.min(settled, listed.length), total: listed.length };
}

/** The session's bytes for this url, or null if it could not be downloaded. */
export async function sessionBytes(url) {
  if (!url) return null;
  if (held.has(url)) return held.get(url);
  if (!listed.includes(url)) listed.push(url);
  return job(url);
}

/** Resolves when every listed file has settled, or when the wait runs out. limit 0 only reports. */
export async function whenSessionAssets(limit = 60000, onProgress) {
  const t0 = Date.now();
  for (;;) {
    const p = sessionProgress();
    onProgress?.(p);
    if (!p.total || p.done >= p.total) return true;
    if (limit <= 0 || Date.now() - t0 >= limit) return false;
    await new Promise((r) => setTimeout(r, 40));
  }
}

export function resetSessionPack() {
  held.clear();
  jobs.clear();
  listed = [];
  settled = 0;
}
