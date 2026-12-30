// Somebody's body drawn a second time, for a replay (killcam.js, matchreplay.js): dressed as they are in the match itself - our own with their
// rank on the sleeve, the paint and what is fitted on the gun they hold (the same as entities/survivors.js puts on the real one).
import { WEAPONS } from '../../shared/defs.js';
import { loadedIn } from '../../shared/rounds.js';
import { createSurvivor } from '../render/models/characters.js';
import { CAN } from '../render/models/fittings.js';

export function doubleOf(g, id) {
  const v = createSurvivor(id * 31 + 7, g.lookOf(id) ?? undefined);
  v.setRank?.(id !== g.myId && g.isEnemy(id) ? 0 : g.match?.teams.get(id)?.level || 0);
  v.setMonitor?.(!!g.match?.teams.get(id)?.tag);
  g.scene.add(v.object);
  return v;
}
// what somebody's gun has on it: { fit, skin, lamp, round (what it is loaded with) }, for a body, for the hands and for a picture of it (ui/realpic.js)
export function gunOf(g, id, item) {
  const st = g.conn.styles.get(id), k = item ? WEAPONS[item]?.slot : -1, own = st && (k === 0 || k === 1);
  return { fit: own ? ((st.fit >> (k * 2)) & 3) | ((st.fit >> (4 + k)) & 1 ? CAN : 0) | ((st.parts?.[k] | 0) << 8) : 0, skin: own ? st.paint[k] | 0 : 0, lamp: st ? { lens: st.lens, paint: st.lamp } : null, round: own ? loadedIn(g.match?.teams.get(id), item) || 0 : 0 };
}
export function arm(g, view, id, item) {
  view.setWeapon(item);
  const st = g.conn.styles.get(id), o = gunOf(g, id, item);
  view.setStyle?.(o.fit, o.skin, st?.pack, st?.dye, st && o.lamp);
}
