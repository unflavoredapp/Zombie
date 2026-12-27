// Block letters laid out as bars: what the airport's names are built of, on the terminal's roof and in the tile of the
// station's walls. Each letter is lines between points of a box 0.62 wide and 1 high, [x0, y0, x1, y1], y up.
const W = 0.62;
const L = [0, 0, 0, 1];
const R = [W, 0, W, 1];
const T = [0, 1, W, 1];
const M = [0, 0.5, W, 0.5];
const B = [0, 0, W, 0];
const GLYPH = {
  A: [L, R, T, M], B: [L, R, T, M, B], C: [L, T, B], D: [L, R, T, B], E: [L, T, M, B], F: [L, T, M], G: [L, T, B, [W, 0, W, 0.5], [W / 2, 0.5, W, 0.5]], H: [L, R, M],
  I: [[W / 2, 0, W / 2, 1]], K: [L, [0, 0.5, W, 1], [0, 0.5, W, 0]], L: [L, B], N: [L, R, [0, 1, W, 0]], O: [L, R, T, B], P: [L, T, M, [W, 0.5, W, 1]],
  R: [L, T, M, [W, 0.5, W, 1], [W * 0.4, 0.5, W, 0]], S: [T, M, B, [0, 0.5, 0, 1], [W, 0, W, 0.5]], T: [T, [W / 2, 0, W / 2, 1]], V: [[0, 1, W / 2, 0], [W, 1, W / 2, 0]], X: [[0, 1, W, 0], [0, 0, W, 1]],
};

// -> [x, y, length, angle] of every bar of `text`, h high, its middle over x 0 and its foot at y 0: a bar's own middle,
// how long it is, and how it is turned in the plane of the letters
export function strokes(text, h) {
  const step = 0.92 * h;
  const out = [];
  [...text].forEach((ch, k) => {
    const x0 = (k - text.length / 2) * step + 0.15 * h;
    for (const [ax, ay, bx, by] of GLYPH[ch] || []) out.push([x0 + ((ax + bx) / 2) * h, ((ay + by) / 2) * h, (Math.hypot(bx - ax, by - ay) + 0.16) * h, Math.atan2(by - ay, bx - ax)]);
  });
  return out;
}
