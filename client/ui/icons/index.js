// The icon of every item a survivor holds in their hands, one file each, named as its model is
// (client/render/models/weapons/<name>.js) and, for a weapon, as its shared/weapons/ file. icons.js adds them to
// the item icons. Guns are drawn in side profile, muzzle to the right; melee weapons blade or head to the right;
// throwables standing up. To add one: a new file here and its line in each of the two lists below (file-name order).
import aa12 from './aa12.js';
import ak47 from './ak47.js';
import atRifle from './at-rifle.js';
import bat from './bat.js';
import crossbow from './crossbow.js';
import dbShotgun from './db-shotgun.js';
import deagle from './deagle.js';
import betty from './betty.js';
import claymore from './claymore.js';
import decoy from './decoy.js';
import fists from './fists.js';
import flamethrower from './flamethrower.js';
import flare from './flare.js';
import flareGun from './flare-gun.js';
import g34 from './g34.js';
import grenade from './grenade.js';
import h6 from './h6.js';
import hammer from './hammer.js';
import honeyBadger from './honey-badger.js';
import huntingRifle from './hunting-rifle.js';
import knife from './knife.js';
import m4a1 from './m4a1.js';
import machete from './machete.js';
import molotov from './molotov.js';
import mp5 from './mp5.js';
import nunchaku from './nunchaku.js';
import pipebomb from './pipebomb.js';
import pistol from './pistol.js';
import revolver from './revolver.js';
import rpg from './rpg.js';
import sak21 from './sak21.js';
import shotgun from './shotgun.js';
import spikedBat from './spiked-bat.js';
import walkie from './walkie.js';

// item id -> [viewBox width, viewBox height, inner markup]
export const HELD_ICONS = {};
for (const { id, icon } of [
  aa12,
  ak47,
  atRifle,
  bat,
  crossbow,
  dbShotgun,
  deagle,
  betty,
  claymore,
  decoy,
  fists,
  flamethrower,
  flare,
  flareGun,
  g34,
  grenade,
  h6,
  hammer,
  honeyBadger,
  huntingRifle,
  knife,
  m4a1,
  machete,
  molotov,
  mp5,
  nunchaku,
  pipebomb,
  pistol,
  revolver,
  rpg,
  sak21,
  shotgun,
  spikedBat,
  walkie,
]) {
  if (HELD_ICONS[id]) throw new Error(`two held item icons for item id ${id}`);
  HELD_ICONS[id] = icon;
}
