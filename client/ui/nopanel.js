// A panel this branch has not got, always shut: what is left standing of the campaign's (its bestiary, card game, perk tree, loadout
// and auction), for the code that asks whether one of them is up before it opens something else.
export const NO_PANEL = Object.freeze({
  open: false, visible: false, show() {}, hide() {}, setOpen() {}, back: () => true, bind() {}, hurt() {}, reset() {}, update() {}, onMessage() {}, look: () => false, chooser() {}, hud: () => null,
});
