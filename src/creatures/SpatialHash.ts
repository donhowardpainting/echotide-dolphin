/**
 * Who is near whom, without asking everybody. Space is cut into cubes and each cube's cubby is found by hashing where it is, so a look
 * round costs the same in a pod of eighty as in a pod of eight. All of its memory is taken once, when it is made.
 */
export class SpatialHash {
  private readonly head: Int32Array; private readonly next: Int32Array; private readonly cx: Int32Array; private readonly cy: Int32Array; private readonly cz: Int32Array; private readonly px: Float32Array; private readonly py: Float32Array; private readonly pz: Float32Array; private readonly mask: number; /** How many are in it. */ size = 0; /** How many bodies the last look compared, all told. */ looked = 0;
  readonly capacity: number; readonly cell: number;
  constructor(capacity: number, cell: number) {
    this.capacity = capacity; this.cell = cell; let n = 16; while (n < capacity * 2) n *= 2; this.mask = n - 1; this.head = new Int32Array(n).fill(-1); const I = () => new Int32Array(capacity), F = () => new Float32Array(capacity); this.next = I(); this.cx = I(); this.cy = I(); this.cz = I(); this.px = F(); this.py = F(); this.pz = F();
  }
  private slot(x: number, y: number, z: number) { return (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & this.mask; }
  clear() { this.head.fill(-1); this.size = 0; }
  /** Put `id` (0 up to the capacity) at a place. Clear it before putting anyone in twice. */
  insert(id: number, x: number, y: number, z: number) {
    const c = this.cell, i = Math.floor(x / c), j = Math.floor(y / c), k = Math.floor(z / c), h = this.slot(i, j, k); this.cx[id] = i; this.cy[id] = j; this.cz[id] = k; this.px[id] = x; this.py[id] = y; this.pz[id] = z; this.next[id] = this.head[h]; this.head[h] = id; this.size++;
  }
  /** Everyone within `r` of a place, written into `out`. @returns how many; never more than `out` holds. */
  query(x: number, y: number, z: number, r: number, out: Int32Array): number {
    const c = this.cell, i0 = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c), j0 = Math.floor((y - r) / c), j1 = Math.floor((y + r) / c), k0 = Math.floor((z - r) / c), k1 = Math.floor((z + r) / c), r2 = r * r; let n = 0; this.looked = 0;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let id = this.head[this.slot(i, j, k)]; id >= 0; id = this.next[id]) {
      if (this.cx[id] !== i || this.cy[id] !== j || this.cz[id] !== k) continue; /* two cubes may share a cubby */ this.looked++; const dx = this.px[id] - x, dy = this.py[id] - y, dz = this.pz[id] - z; if (dx * dx + dy * dy + dz * dz <= r2) { if (n >= out.length) return n; out[n++] = id; }
    } return n;
  }
}
