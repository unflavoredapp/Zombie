// The card over the black while a map is built (Game.onWorld): building one holds the page for a moment, so the card has to be on screen
// before that starts, and its spinner turns on the compositor while the page is frozen.
export class LoadingCard {
  constructor(parent, before, own) {
    const el = (tag, cls, p, text) => {
      const d = document.createElement(tag);
      d.className = cls;
      if (text) d.textContent = text;
      p.appendChild(d);
      return d;
    };
    this.root = document.createElement('div');
    this.root.className = 'cine-load';
    parent.insertBefore(this.root, before); // (under the letterbox bars and the skip line)
    const mid = el('div', 'cine-load-mid', this.root);
    el('div', 'cine-load-spin', mid);
    el('div', 'cine-load-title', mid, own.title);
    el('div', 'cine-load-sub', mid, own.sub);
    this.on = false;
    this.painted = false; // it has been on screen for a frame (what the swap waits for)
    this.turn = 0;
    this.forced = false; // put up by the world swap ahead of the cut: it stays up until the mainland's first shot
  }
  // now: at once, without fading in (the swap is waiting on it)
  set(on, now = false) {
    if (now) this.forced = true;
    if (on === this.on) return;
    this.on = on;
    this.painted = false;
    this.root.classList.toggle('now', now);
    this.root.classList.toggle('on', on);
    const turn = ++this.turn;
    if (on) requestAnimationFrame(() => requestAnimationFrame(() => turn === this.turn && (this.painted = true)));
  }
}
