// The achievements past the original list (shared/achievements.js). Numbers start at 72: nothing already given
// out is renumbered. Counters use the same lifetime stats; feats are ones the game already sees, or a weapon
// or a kind of the dead the kill hook can name.
import { ITEM } from './defs.js';
import { ZTYPE } from './defs.js';

const C = (n, id, tier, stat, goal, name, desc, icon, extra) => ({ n, id, group: 'progress', tier, stat, goal, name, desc, icon, ...extra });
const F = (n, id, group, tier, name, desc, icon, extra) => ({ n, id, group, tier, name, desc, icon, ...extra });

let n = 72;
const next = () => n++;

const rows = [];
const counter = (id, tier, stat, goal, name, desc, icon, extra) => rows.push(C(next(), id, tier, stat, goal, name, desc, icon, extra));
const feat = (id, group, tier, name, desc, icon, extra) => rows.push(F(next(), id, group, tier, name, desc, icon, extra));

// lifetime ladders: goals the original list does not already use
const LADDERS = {
  kills: [
    [25, 'bronze', 'Warm Hands', 'Put down 25 of the dead.', 'skull'],
    [50, 'bronze', 'Clearing Out', 'Put down 50 of the dead.', 'skull'],
    [250, 'silver', 'Street Sweeper', 'Put down 250 of the dead.', 'horde'],
    [500, 'silver', 'No Quiet Night', 'Put down 500 of the dead.', 'horde'],
    [2500, 'gold', 'The Valley Remembers', 'Put down 2,500 of the dead.', 'horde'],
    [5000, 'gold', 'Ash and Brass', 'Put down 5,000 of the dead.', 'bossSkull'],
    [25000, 'platinum', 'No End of Them', 'Put down 25,000 of the dead.', 'bossSkull'],
    [50000, 'majestic', 'A Field of Brass', 'Put down 50,000 of the dead.', 'bossSkull'],
    [100000, 'legendary', 'The Long Cull', 'Put down 100,000 of the dead.', 'crown'],
    [250000, 'mythic', 'Nothing Left Standing', 'Put down 250,000 of the dead.', 'crown'],
    [500000, 'mythic', 'The Last Count', 'Put down 500,000 of the dead.', 'trophy'],
    [15, 'bronze', 'First Dozen More', 'Put down 15 of the dead.', 'skull'],
    [75, 'bronze', 'Hold the Street', 'Put down 75 of the dead.', 'skull'],
    [150, 'silver', 'No End in Sight', 'Put down 150 of the dead.', 'horde'],
    [750, 'silver', 'Brass on the Ground', 'Put down 750 of the dead.', 'horde'],
    [1500, 'gold', 'A Long Night of It', 'Put down 1,500 of the dead.', 'horde'],
    [7500, 'gold', 'The Piles Grow', 'Put down 7,500 of the dead.', 'bossSkull'],
    [15000, 'platinum', 'Past Counting', 'Put down 15,000 of the dead.', 'bossSkull'],
    [35000, 'majestic', 'The Valley Thins', 'Put down 35,000 of the dead.', 'bossSkull'],
    [75000, 'legendary', 'Still Coming', 'Put down 75,000 of the dead.', 'crown'],
    [150000, 'legendary', 'No Quiet Valley', 'Put down 150,000 of the dead.', 'crown'],
    [350000, 'mythic', 'The Horde Breaks', 'Put down 350,000 of the dead.', 'trophy'],
    [40, 'bronze', 'Keep Swinging', 'Put down 40 of the dead.', 'skull'],
    [300, 'silver', 'The Street Goes Quiet', 'Put down 300 of the dead.', 'horde'],
  ],
  nights: [
    [3, 'bronze', 'Three Dawns', 'See 3 nights through.', 'sun'],
    [5, 'bronze', 'A Week of Dark', 'See 5 nights through.', 'moon'],
    [25, 'silver', 'Used to the Dark', 'See 25 nights through.', 'moon'],
    [75, 'gold', 'Seasoned', 'See 75 nights through.', 'moon'],
    [100, 'platinum', 'Hundred Dawns', 'See 100 nights through.', 'sun'],
    [200, 'majestic', 'Two Hundred', 'See 200 nights through.', 'sun'],
    [365, 'legendary', 'A Year of Nights', 'See 365 nights through.', 'crown'],
    [600, 'mythic', 'No More Counting', 'See 600 nights through.', 'trophy'],
    [2, 'bronze', 'Another Morning', 'See 2 nights through.', 'sun'],
    [7, 'bronze', 'Seven Dawns', 'See 7 nights through.', 'sun'],
    [15, 'silver', 'Half a Month of Nights', 'See 15 nights through.', 'moon'],
    [35, 'silver', 'The Dark is Ordinary', 'See 35 nights through.', 'moon'],
    [60, 'gold', 'Sixty Dawns', 'See 60 nights through.', 'sun'],
    [150, 'platinum', 'Past a Hundred', 'See 150 nights through.', 'sun'],
    [250, 'majestic', 'The Long Watch', 'See 250 nights through.', 'crown'],
    [450, 'legendary', 'Dawn After Dawn', 'See 450 nights through.', 'crown'],
    [800, 'mythic', 'Every Night There Was', 'See 800 nights through.', 'trophy'],
    [4, 'bronze', 'Four Dawns', 'See 4 nights through.', 'sun'],
    [20, 'silver', 'Twenty Mornings', 'See 20 nights through.', 'moon'],
  ],
  escapes: [
    [3, 'bronze', 'Twice More', 'Escape the valley 3 times.', 'car'],
    [10, 'silver', 'Road Regular', 'Escape the valley 10 times.', 'car'],
    [50, 'gold', 'The Long Way Out', 'Escape the valley 50 times.', 'car'],
    [100, 'platinum', 'Century of Roads', 'Escape the valley 100 times.', 'flag'],
    [200, 'majestic', 'Always the Car', 'Escape the valley 200 times.', 'flag'],
    [350, 'legendary', 'Every Road Home', 'Escape the valley 350 times.', 'crown'],
    [500, 'mythic', 'The Valley Lets You Go', 'Escape the valley 500 times.', 'trophy'],
    [2, 'bronze', 'Out Again', 'Escape the valley twice.', 'car'],
    [7, 'bronze', 'Know the Road', 'Escape the valley 7 times.', 'car'],
    [15, 'silver', 'The Usual Way Out', 'Escape the valley 15 times.', 'car'],
    [35, 'silver', 'Keys in Hand', 'Escape the valley 35 times.', 'car'],
    [75, 'gold', 'The Road Knows You', 'Escape the valley 75 times.', 'flag'],
    [150, 'platinum', 'Out More Than In', 'Escape the valley 150 times.', 'flag'],
    [275, 'majestic', 'No Road Closed', 'Escape the valley 275 times.', 'crown'],
    [425, 'legendary', 'The Last Mile', 'Escape the valley 425 times.', 'crown'],
    [650, 'mythic', 'Gone for Good', 'Escape the valley 650 times.', 'trophy'],
    [4, 'bronze', 'Four Roads Out', 'Escape the valley 4 times.', 'car'],
    [20, 'silver', 'Twenty Escapes', 'Escape the valley 20 times.', 'car'],
  ],
  headshots: [
    [10, 'bronze', 'Clean Shot', 'Kill 10 of the dead with a shot to the head.', 'headshot'],
    [50, 'bronze', 'Steady Hands', 'Kill 50 with a shot to the head.', 'headshot'],
    [100, 'silver', 'Through the Eye', 'Kill 100 with a shot to the head.', 'headshot'],
    [500, 'silver', 'No Wasted Round', 'Kill 500 with a shot to the head.', 'headshot'],
    [1000, 'gold', 'Marksman', 'Kill 1,000 with a shot to the head.', 'headshot'],
    [5000, 'platinum', 'One Breath', 'Kill 5,000 with a shot to the head.', 'headshot'],
    [10000, 'majestic', 'The Quiet Rifle', 'Kill 10,000 with a shot to the head.', 'crown'],
    [25000, 'legendary', 'Never the Body', 'Kill 25,000 with a shot to the head.', 'crown'],
    [50000, 'mythic', 'A Single Point', 'Kill 50,000 with a shot to the head.', 'trophy'],
    [5, 'bronze', 'Lucky Shot', 'Kill 5 of the dead with a shot to the head.', 'headshot'],
    [75, 'bronze', 'Keep the Sight', 'Kill 75 with a shot to the head.', 'headshot'],
    [175, 'silver', 'Breath Out', 'Kill 175 with a shot to the head.', 'headshot'],
    [750, 'silver', 'The Same Spot', 'Kill 750 with a shot to the head.', 'headshot'],
    [1750, 'gold', 'No Second Shot', 'Kill 1,750 with a shot to the head.', 'headshot'],
    [3500, 'gold', 'Still and Sure', 'Kill 3,500 with a shot to the head.', 'headshot'],
    [7500, 'platinum', 'The Long Sight', 'Kill 7,500 with a shot to the head.', 'headshot'],
    [15000, 'majestic', 'Nothing but the Head', 'Kill 15,000 with a shot to the head.', 'crown'],
    [35000, 'legendary', 'A Perfect Habit', 'Kill 35,000 with a shot to the head.', 'crown'],
    [75000, 'mythic', 'Every Shot Counted', 'Kill 75,000 with a shot to the head.', 'trophy'],
    [15, 'bronze', 'Fifteen Clean', 'Kill 15 of the dead with a shot to the head.', 'headshot'],
    [300, 'silver', 'Three Hundred Clean', 'Kill 300 with a shot to the head.', 'headshot'],
  ],
  revives: [
    [5, 'bronze', 'On Your Feet', 'Revive 5 teammates.', 'cross'],
    [10, 'bronze', 'Stay With Me', 'Revive 10 teammates.', 'cross'],
    [50, 'silver', 'Always There', 'Revive 50 teammates.', 'heart'],
    [200, 'gold', 'Nobody Stays Down', 'Revive 200 teammates.', 'heart'],
    [400, 'platinum', 'The One Who Comes Back', 'Revive 400 teammates.', 'heart'],
    [750, 'majestic', 'A Hundred Hands', 'Revive 750 teammates.', 'crown'],
    [1200, 'legendary', 'Still Breathing', 'Revive 1,200 teammates.', 'crown'],
    [2000, 'mythic', 'No One Left Down', 'Revive 2,000 teammates.', 'trophy'],
    [3, 'bronze', 'Up You Get', 'Revive 3 teammates.', 'cross'],
    [15, 'bronze', 'Still With Us', 'Revive 15 teammates.', 'cross'],
    [35, 'silver', 'Hands Full', 'Revive 35 teammates.', 'heart'],
    [75, 'silver', 'The One They Call', 'Revive 75 teammates.', 'heart'],
    [150, 'gold', 'Back on Their Feet', 'Revive 150 teammates.', 'heart'],
    [300, 'platinum', 'Never Too Late', 'Revive 300 teammates.', 'heart'],
    [550, 'majestic', 'Every Time', 'Revive 550 teammates.', 'crown'],
    [900, 'legendary', 'The Long Watch Over Them', 'Revive 900 teammates.', 'crown'],
    [1500, 'mythic', 'Nobody Stays Gone', 'Revive 1,500 teammates.', 'trophy'],
    [8, 'bronze', 'Eight Back Up', 'Revive 8 teammates.', 'cross'],
  ],
  crafted: [
    [25, 'bronze', 'Bench Work', 'Craft 25 things.', 'wrench'],
    [50, 'bronze', 'Spare Parts', 'Craft 50 things.', 'wrench'],
    [250, 'silver', 'Busy Bench', 'Craft 250 things.', 'hammer'],
    [500, 'silver', 'Shop Floor', 'Craft 500 things.', 'hammer'],
    [2500, 'gold', 'The Whole Bench', 'Craft 2,500 things.', 'hammer'],
    [5000, 'platinum', 'Made, Not Found', 'Craft 5,000 things.', 'gear'],
    [10000, 'majestic', 'A Town of Tools', 'Craft 10,000 things.', 'gear'],
    [25000, 'legendary', 'Nothing Store-Bought', 'Craft 25,000 things.', 'crown'],
    [50000, 'mythic', 'The Last Workshop', 'Craft 50,000 things.', 'trophy'],
    [5, 'bronze', 'First Real Job', 'Craft 5 things.', 'wrench'],
    [75, 'bronze', 'The Bench Stays Warm', 'Craft 75 things.', 'wrench'],
    [150, 'silver', 'Made to Last', 'Craft 150 things.', 'hammer'],
    [750, 'silver', 'Orders Waiting', 'Craft 750 things.', 'hammer'],
    [1500, 'gold', 'The Shop Never Closes', 'Craft 1,500 things.', 'hammer'],
    [3500, 'gold', 'Built for the Night', 'Craft 3,500 things.', 'gear'],
    [7500, 'platinum', 'A Warehouse of It', 'Craft 7,500 things.', 'gear'],
    [15000, 'majestic', 'Made by Hand', 'Craft 15,000 things.', 'crown'],
    [35000, 'legendary', 'No Empty Bench', 'Craft 35,000 things.', 'crown'],
    [75000, 'mythic', 'Everything Worth Making', 'Craft 75,000 things.', 'trophy'],
    [15, 'bronze', 'Fifteen Made', 'Craft 15 things.', 'wrench'],
  ],
  salvaged: [
    [25, 'bronze', 'Loose Screws', 'Tear 25 things down for parts.', 'container'],
    [50, 'bronze', 'Useful Scrap', 'Tear 50 things down for parts.', 'container'],
    [250, 'silver', 'Down to the Bolts', 'Tear 250 things down for parts.', 'container'],
    [1000, 'gold', 'The Whole Wreck', 'Tear 1,000 things down for parts.', 'container'],
    [2500, 'platinum', 'Nothing Left Whole', 'Tear 2,500 things down for parts.', 'gear'],
    [5000, 'majestic', 'A Yard of Scrap', 'Tear 5,000 things down for parts.', 'gear'],
    [10000, 'legendary', 'Every Bolt Counted', 'Tear 10,000 things down for parts.', 'crown'],
    [25000, 'mythic', 'The Valley Stripped', 'Tear 25,000 things down for parts.', 'trophy'],
    [5, 'bronze', 'First Tear Down', 'Tear 5 things down for parts.', 'container'],
    [75, 'bronze', 'A Bin of Parts', 'Tear 75 things down for parts.', 'container'],
    [150, 'silver', 'Sort the Pile', 'Tear 150 things down for parts.', 'container'],
    [350, 'silver', 'Nothing Wasted Yet', 'Tear 350 things down for parts.', 'container'],
    [750, 'gold', 'The Yard Fills', 'Tear 750 things down for parts.', 'gear'],
    [1500, 'gold', 'Down to Scrap', 'Tear 1,500 things down for parts.', 'gear'],
    [3500, 'platinum', 'A Mountain of Parts', 'Tear 3,500 things down for parts.', 'gear'],
    [7500, 'majestic', 'Stripped Clean', 'Tear 7,500 things down for parts.', 'crown'],
    [15000, 'legendary', 'Every Wreck Opened', 'Tear 15,000 things down for parts.', 'crown'],
    [35000, 'mythic', 'Nothing Left to Take', 'Tear 35,000 things down for parts.', 'trophy'],
    [15, 'bronze', 'Fifteen Torn Down', 'Tear 15 things down for parts.', 'container'],
  ],
  trees: [
    [5, 'bronze', 'Kindling', 'Fell 5 trees.', 'axe'],
    [10, 'bronze', 'A Stack of Wood', 'Fell 10 trees.', 'axe'],
    [50, 'silver', 'Clearing the Lot', 'Fell 50 trees.', 'axe'],
    [100, 'silver', 'Timber Line', 'Fell 100 trees.', 'axe'],
    [500, 'gold', 'Open Ground', 'Fell 500 trees.', 'axe'],
    [1000, 'platinum', 'No Shade Left', 'Fell 1,000 trees.', 'axe'],
    [2500, 'majestic', 'The Bare Valley', 'Fell 2,500 trees.', 'crown'],
    [5000, 'legendary', 'Every Trunk', 'Fell 5,000 trees.', 'crown'],
    [10000, 'mythic', 'Not One Tree Standing', 'Fell 10,000 trees.', 'trophy'],
    [3, 'bronze', 'First Chips', 'Fell 3 trees.', 'axe'],
    [15, 'bronze', 'A Cord of Wood', 'Fell 15 trees.', 'axe'],
    [35, 'silver', 'The Woodpile Grows', 'Fell 35 trees.', 'axe'],
    [75, 'silver', 'Axes Dull', 'Fell 75 trees.', 'axe'],
    [150, 'gold', 'The Grove Goes', 'Fell 150 trees.', 'axe'],
    [350, 'gold', 'Open Sky', 'Fell 350 trees.', 'axe'],
    [750, 'platinum', 'Stumps Everywhere', 'Fell 750 trees.', 'axe'],
    [1500, 'majestic', 'The Forest Line', 'Fell 1,500 trees.', 'crown'],
    [3500, 'legendary', 'No Grove Left', 'Fell 3,500 trees.', 'crown'],
    [7500, 'mythic', 'The Last Standing Tree', 'Fell 7,500 trees.', 'trophy'],
    [8, 'bronze', 'Eight Trees', 'Fell 8 trees.', 'axe'],
  ],
  distance: [
    [2500, 'bronze', 'Down the Road', 'Cover 2.5 km as a survivor.', 'compass'],
    [5000, 'bronze', 'Past the Creek', 'Cover 5 km as a survivor.', 'compass'],
    [25000, 'silver', 'Across the Valley', 'Cover 25 km as a survivor.', 'map'],
    [50000, 'silver', 'Further Than Town', 'Cover 50 km as a survivor.', 'map'],
    [250000, 'gold', 'Hundreds of Roads', 'Cover 250 km as a survivor.', 'map'],
    [500000, 'platinum', 'The Long Country', 'Cover 500 km as a survivor.', 'map'],
    [1000000, 'majestic', 'A Thousand Kilometres', 'Cover 1,000 km as a survivor.', 'crown'],
    [2500000, 'legendary', 'No Map Left', 'Cover 2,500 km as a survivor.', 'crown'],
    [5000000, 'mythic', 'Walked It All', 'Cover 5,000 km as a survivor.', 'trophy'],
    [1500, 'bronze', 'Past the Fence', 'Cover 1.5 km as a survivor.', 'compass'],
    [7500, 'bronze', 'Further In', 'Cover 7.5 km as a survivor.', 'compass'],
    [15000, 'silver', 'The Next Town', 'Cover 15 km as a survivor.', 'map'],
    [75000, 'silver', 'Roads on Roads', 'Cover 75 km as a survivor.', 'map'],
    [150000, 'gold', 'A Long Circuit', 'Cover 150 km as a survivor.', 'map'],
    [350000, 'gold', 'Far From the Car', 'Cover 350 km as a survivor.', 'map'],
    [750000, 'platinum', 'The Whole Map', 'Cover 750 km as a survivor.', 'map'],
    [1500000, 'majestic', 'Further Than Home', 'Cover 1,500 km as a survivor.', 'crown'],
    [3500000, 'legendary', 'No Horizon Left', 'Cover 3,500 km as a survivor.', 'crown'],
    [7500000, 'mythic', 'Walked Past the Valley', 'Cover 7,500 km as a survivor.', 'trophy'],
    [3500, 'bronze', 'Past the Bridge', 'Cover 3.5 km as a survivor.', 'compass'],
  ],
  days: [
    [2, 'bronze', 'Back Again', 'Play on 2 different days.', 'sun'],
    [5, 'bronze', 'Most Evenings', 'Play on 5 different days.', 'sun'],
    [7, 'silver', 'A Week of It', 'Play on 7 different days.', 'sun'],
    [14, 'silver', 'Two Weeks', 'Play on 14 different days.', 'sun'],
    [60, 'gold', 'Two Months', 'Play on 60 different days.', 'sun'],
    [100, 'platinum', 'A Hundred Days', 'Play on 100 different days.', 'sun'],
    [200, 'majestic', 'Most of a Year', 'Play on 200 different days.', 'crown'],
    [365, 'legendary', 'Every Season', 'Play on 365 different days.', 'crown'],
    [500, 'mythic', 'Still Here', 'Play on 500 different days.', 'trophy'],
    [4, 'bronze', 'A Few Evenings', 'Play on 4 different days.', 'sun'],
    [21, 'silver', 'Three Weeks', 'Play on 21 different days.', 'sun'],
    [45, 'gold', 'A Month and a Half', 'Play on 45 different days.', 'sun'],
    [90, 'gold', 'Three Months', 'Play on 90 different days.', 'sun'],
    [150, 'platinum', 'Half a Year Nearly', 'Play on 150 different days.', 'sun'],
    [250, 'majestic', 'Most Days', 'Play on 250 different days.', 'crown'],
    [300, 'legendary', 'Three Hundred Days', 'Play on 300 different days.', 'crown'],
    [450, 'mythic', 'A Long Stay', 'Play on 450 different days.', 'trophy'],
    [730, 'mythic', 'Two Years of Nights', 'Play on 730 different days.', 'trophy'],
    [6, 'bronze', 'Six Days In', 'Play on 6 different days.', 'sun'],
  ],
};

for (const [stat, steps] of Object.entries(LADDERS)) {
  for (const [goal, tier, name, desc, icon] of steps) {
    const id = stat === 'distance' ? `distance_${goal}` : `${stat}_${goal}`;
    counter(id, tier, stat, goal, name, desc, icon, stat === 'distance' ? { unit: 'm' } : undefined);
  }
}

// weapons the original list did not name
feat('kill_bat', 'combat', 'bronze', 'Batter Up', 'Kill one of the dead with a baseball bat.', `item:${ITEM.BAT}`);
feat('kill_spiked', 'combat', 'bronze', 'Nails and Wire', 'Kill one with a spiked bat.', `item:${ITEM.SPIKED_BAT}`);
feat('kill_machete', 'combat', 'bronze', 'Cleaver', 'Kill one with a machete.', `item:${ITEM.MACHETE}`);
feat('kill_hammer', 'combat', 'bronze', 'Tool Time', 'Kill one with a hammer.', `item:${ITEM.HAMMER}`);
feat('kill_nunchaku', 'combat', 'silver', 'Chain Reaction', 'Kill one with the nunchucks.', `item:${ITEM.NUNCHAKU}`);
feat('kill_mp5', 'combat', 'silver', 'Short and Loud', 'Kill one with an MP5.', `item:${ITEM.MP5}`);
feat('kill_crossbow', 'combat', 'silver', 'Quiet Bolt', 'Kill one with a crossbow.', `item:${ITEM.CROSSBOW}`);

// one of each kind
const KINDS = [
  [ZTYPE.WALKER, 'kill_walker', 'bronze', 'Just a Walker', 'Kill a Walker.', 'skull'],
  [ZTYPE.RUNNER, 'kill_runner', 'bronze', 'Catch Me', 'Kill a Runner.', 'bolt'],
  [ZTYPE.DOG, 'kill_dog', 'bronze', 'Bad Dog', 'Kill a zombie dog.', 'claw'],
  [ZTYPE.BAT, 'kill_batkind', 'bronze', 'Out of the Air', 'Kill a bat.', 'claw'],
  [ZTYPE.BABY, 'kill_baby', 'bronze', 'Small and Loud', 'Kill a zombie baby.', 'claw'],
  [ZTYPE.CRAWLER, 'kill_crawler', 'silver', 'Off Your Face', 'Kill a Crawler.', 'eye'],
  [ZTYPE.SPITTER, 'kill_spitter', 'silver', 'No Acid Today', 'Kill a Spitter.', 'drop'],
  [ZTYPE.LEAPER, 'kill_leaper', 'silver', 'Stay Down', 'Kill a Leaper.', 'hand'],
  [ZTYPE.BOOMER, 'kill_boomer', 'silver', 'Popped', 'Kill a Boomer.', 'blast'],
  [ZTYPE.ROPER, 'kill_roper', 'silver', 'Cut the Line', 'Kill a Roper.', 'link'],
  [ZTYPE.SMOKER, 'kill_smoker', 'gold', 'Clear Air', 'Kill a Smoker.', 'fog'],
  [ZTYPE.FLAMMER, 'kill_flammer', 'gold', 'Firebreak', 'Kill a Flammer.', 'flame'],
  [ZTYPE.SCREECHER, 'kill_screecher', 'gold', 'Quiet Please', 'Kill a Screecher.', 'horn'],
  [ZTYPE.MOTHER, 'kill_mother', 'gold', 'No More Brood', 'Kill a Mother.', 'claw'],
  [ZTYPE.SHADE, 'kill_shade', 'gold', 'Into the Light', 'Kill a Shade.', 'flashlight'],
  [ZTYPE.LISTENER, 'kill_listener', 'gold', 'Heard You First', 'Kill a Listener.', 'horn'],
  [ZTYPE.HANGER, 'kill_hanger', 'silver', 'Look Up', 'Kill a Hanger.', 'claw'],
  [ZTYPE.DROWNED, 'kill_drowned', 'gold', 'Come Up for Air', 'Kill one of the Drowned.', 'drop'],
  [ZTYPE.BOSS_BRUTE, 'kill_brute', 'platinum', 'The Brute Falls', 'Kill the Brute.', 'bossSkull'],
  [ZTYPE.BOSS_ALPHA, 'kill_alpha', 'platinum', 'Pack Leader', 'Kill the Alpha.', 'bossSkull'],
  [ZTYPE.BOSS_BLOATER, 'kill_bloater', 'majestic', 'Stand Clear', 'Kill the Bloater.', 'bossSkull'],
  [ZTYPE.BOSS_ABOMINATION, 'kill_abomination', 'legendary', 'The Abomination', 'Kill the Abomination.', 'crown'],
  [ZTYPE.BOSS_HIVEQUEEN, 'kill_hivequeen', 'mythic', 'The Hive Falls', 'Kill the Hive Queen.', 'crown'],
  [ZTYPE.BOSS_SIGHTLESS, 'kill_sightless', 'mythic', 'The Bottom of It', 'Kill the Sightless.', 'crown'],
];
for (const [, id, tier, name, desc, icon] of KINDS) feat(id, 'combat', tier, name, desc, icon);

feat('grenade_3', 'combat', 'bronze', 'Three in One', 'Kill 3 of the dead with one grenade or pipe bomb.', `item:${ITEM.GRENADE}`);
feat('grenade_8', 'combat', 'platinum', 'Packed Tight', 'Kill 8 of the dead with one grenade or pipe bomb.', `item:${ITEM.GRENADE}`);
feat('grenade_12', 'combat', 'majestic', 'The Whole Crowd', 'Kill 12 of the dead with one grenade or pipe bomb.', 'blast');
feat('grenade_16', 'combat', 'legendary', 'Nothing Left in the Blast', 'Kill 16 of the dead with one grenade or pipe bomb.', 'blast');
feat('grenade_20', 'combat', 'mythic', 'One Throw', 'Kill 20 of the dead with one grenade or pipe bomb.', 'crown');

export const MORE_ACHIEVEMENTS = rows;
export const KIND_FEATS = Object.fromEntries(KINDS.map(([type, id]) => [type, id]));
export const BLAST_FEATS = [
  [3, 'grenade_3'],
  [5, 'grenade_5'],
  [8, 'grenade_8'],
  [12, 'grenade_12'],
  [16, 'grenade_16'],
  [20, 'grenade_20'],
];
