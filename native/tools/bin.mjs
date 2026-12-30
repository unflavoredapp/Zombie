// Bytes written one value after another, as native/src/base/files.h reads them.
export class Bin {
  constructor() { this.b = Buffer.alloc(1 << 20); this.n = 0; }
  room(k) { if (this.n + k > this.b.length) { const c = Buffer.alloc(Math.max(this.b.length * 2, this.n + k)); this.b.copy(c, 0, 0, this.n); this.b = c; } }
  u8(v) { this.room(1); this.b[this.n++] = v; return this; }
  u16(v) { this.room(2); this.n = this.b.writeUInt16LE(v & 0xffff, this.n); return this; }
  u32(v) { this.room(4); this.n = this.b.writeUInt32LE(v >>> 0, this.n); return this; }
  i32(v) { this.room(4); this.n = this.b.writeInt32LE(v | 0, this.n); return this; }
  f32(...v) { this.room(4 * v.length); for (const q of v) this.n = this.b.writeFloatLE(q ?? 0, this.n); return this; }
  str(s) { const t = Buffer.from(String(s), 'utf8'); this.u16(t.length); return this.raw(t); }
  text(s) { const t = Buffer.from(String(s), 'utf8'); this.u32(t.length); return this.raw(t); }
  raw(t) { const q = Buffer.isBuffer(t) ? t : Buffer.from(t.buffer, t.byteOffset, t.byteLength); this.room(q.length); q.copy(this.b, this.n); this.n += q.length; return this; }
  list(t) { this.u32(t.length); return this.raw(t); }
  done() { return this.b.subarray(0, this.n); }
}
// a table of names, each known by its place in it
export class Names {
  constructor() { this.list = []; this.at = new Map(); }
  of(s) { let k = this.at.get(s); if (k === undefined) this.at.set(s, (k = this.list.length)), this.list.push(s); return k; }
  write(b) { b.u32(this.list.length); for (const s of this.list) b.str(s); return b; }
}
