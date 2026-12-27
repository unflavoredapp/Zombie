// How many bots a game can be made with (server/bots.js), apart from the bots themselves: the network thread asks it, and
// has no use for the simulation they are played with.
export const BOT_CHOICES = [0, 4, 5, 6, 12];
export const botsOf = (n) => (BOT_CHOICES.includes(n) ? n : 0);
export const BOT_HURT = 0.5; // what a blow does to a bot, of what it does to a survivor somebody plays
