// Marks each of a world's solids with the part it is the solid of, as shared/worldkit.js builds it (tools/maps.mjs loads it with this).
import { register } from 'node:module';
const code = `
export async function load(url, ctx, next) {
  const r = await next(url, ctx);
  if (!url.endsWith('/shared/worldkit.js')) return r;
  let s = String(r.source);
  s = s.replaceAll('staticGrid.add(col);\\n      return col;', '(col.part = -1, staticGrid.add(col));\\n      return col;');
  s = s.replace(/^(\\s*(?:if \\(.*\\) )?)staticGrid\\.add\\(col\\);/gm, (m, a) => a + '(col.part ??= parts.length - 1, staticGrid.add(col));');
  return { ...r, source: s };
}`;
register('data:text/javascript,' + encodeURIComponent(code));
