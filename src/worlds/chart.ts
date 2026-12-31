import { clamp, smooth, TAU } from '../core/math';
import { BORDER, CENTRE, compassOf, HOME_REGION, REGIONS, type Compass, type RegionId, type SeaId } from '../core/regions';
import type { Reef } from './Reef';
import { afar } from './Terrain';

type RGB = readonly [number, number, number];
/** How far out the home reef's edge lies: its own places reach further than the other seas. */ export const EDGE_HOME = 123;
/** Metres past the line where the next sea begins; negative inside. */
export const beyond = (id: RegionId, x: number, z: number) => (id === HOME_REGION ? afar(x, z) - EDGE_HOME : Math.hypot(x - CENTRE.x, z - CENTRE.z) - BORDER);

/** Water by depth, metres: the same scale in every sea, so a bay looks shallow beside a trench. */
const WATER: readonly [number, RGB][] = [[0, [168, 240, 226]], [5, [112, 217, 211]], [12, [62, 178, 197]], [20, [40, 139, 181]], [32, [30, 101, 158]], [48, [27, 70, 128]], [75, [31, 46, 98]], [110, [30, 27, 70]], [165, [17, 10, 38]]];
/** What stands proud of the sand: living coral where it is warm, oyster bars, bare or frosted rock elsewhere. */
const ROCK: Record<RegionId, RGB> = { 'open-ocean': [120, 150, 170], caribbean: [255, 128, 104], chesapeake: [188, 176, 124], mediterranean: [214, 190, 146], pacific: [120, 164, 122], antarctica: [150, 172, 190], arctic: [142, 162, 182], 'great-barrier-reef': [255, 122, 152], 'mariana-trench': [132, 92, 104] };
const ICE: RGB = [228, 243, 250], VOID: RGB = [5, 20, 33];

function water(d: number): RGB {
  let i = 1; while (i < WATER.length - 1 && d > WATER[i][0]) i++; const [a, A] = WATER[i - 1], [b, B] = WATER[i], k = clamp((d - a) / (b - a), 0, 1); return [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k];
}
const srgb = (c: RGB): RGB => [255 * c[0] ** (1 / 2.2), 255 * c[1] ** (1 / 2.2), 255 * c[2] ** (1 / 2.2)];

export interface Chart {
  region: RegionId; canvas: HTMLCanvasElement; /** World place of its corner, and metres to a pixel. */ x: number; z: number; m: number;
  /** The edge of this sea, one line for each neighbour, in world metres. */ edges: { way: Compass; to: SeaId; path: Path2D }[];
  /** Depth of the shallowest and the deepest ground inside the edge. */ shallow: number; deep: number; /** Metres between contours. */ step: number; /** Milliseconds it took. */ took: number;
}

/**
 * A chart of the ground that is really there: read once from the height field the seabed is drawn from and swum over, with the coral heads,
 * boulders and ice that stand in it. Depth is colour, slope is light from the north-west, and contours are drawn at even steps.
 * It stops for breath after every row, so it can be spread over as many frames as it needs.
 */
export function* drawChart(id: RegionId, reef: Reef): Generator<void, Chart> {
  let took = 0, t0 = performance.now(); const rest = () => { took += performance.now() - t0; }, home = id === HOME_REGION, T = reef.ter, R = reef.region, land = reef.country.land;
  const n = home ? 480 : 440, w = home ? 400 : 264, m = w / n, x0 = CENTRE.x - w / 2, z0 = (home ? -32 : CENTRE.z) - w / 2, W = n + 1;
  const h = new Float32Array(W * W), rk = new Float32Array(W * W); let low = 0, high = -1e3;
  for (let j = 0; j < W; j++) { rest(); yield; t0 = performance.now(); for (let i = 0; i < W; i++) {
    const k = j * W + i, x = x0 + i * m, z = z0 + j * m; const bare = T.height(x, z); let y = home ? reef.groundAt(x, z) : bare; let r = smooth(0.3, 0.7, T.rock(x, z));
    if (!home) { const near = R?.near(x, z); if (near) for (const d of near) { const q = d.r * d.r - (x - d.x) ** 2 - (z - d.z) ** 2, top = d.y + Math.sqrt(Math.max(0, q)) * 0.86; /* what breaks the surface is floating ice, and drawn as that */ if (q > 0 && d.y + d.r < 0 && top > y) y = top; } }
    if (y > bare + 0.3) r = 1; h[k] = y; rk[k] = r; if (beyond(id, x, z) < 0) { low = Math.min(low, y); high = Math.max(high, y); }
  } }
  const deep = -low, shallow = Math.max(0, -high), range = deep - shallow, step = range < 40 ? 5 : range < 75 ? 10 : 20;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = n; const g = canvas.getContext('2d')!, img = g.createImageData(n, n), px = img.data, reefy = ROCK[id], sand = srgb(land.sand), veg = srgb(land.veg), crag = srgb(land.rock);
  for (let j = 0; j < n; j++) { rest(); yield; t0 = performance.now(); for (let i = 0; i < n; i++) {
    const k = j * W + i, x = x0 + i * m, z = z0 + j * m, y = h[k], sx = (h[k + 1] - y) / m, sz = (h[k + W] - y) / m, steep = Math.hypot(sx, sz); let r: number, b: number, e: number;
    const mix = (c: RGB, a: number) => { r += (c[0] - r) * a; e += (c[1] - e) * a; b += (c[2] - b) * a; };
    if (y > 0) { [r, e, b] = sand; mix(veg, smooth(1, 2.2, y)); mix(crag, smooth(0.5, 1.1, steep)); mix(ICE, smooth(land.snowline - 3, land.snowline + 4, y)); } else { [r, e, b] = water(-y); mix(reefy, rk[k] * (0.12 + 0.5 * smooth(44, 14, -y))); }
    const lit = 1 + clamp((sx + sz) * 0.42, -0.34, 0.34); r *= lit; e *= lit; b *= lit;
    /* contours, faded where the ground is too flat for one to mean anything, and the waterline */
    if (steep > 0.03) { const f = -y / step, off = (Math.abs(f - Math.round(f)) * step) / steep / m, line = clamp(1.15 - off, 0, 1) * smooth(0.03, 0.12, steep); if (y > 0.4 || Math.round(f) < 1) { const shore = clamp(1.6 - Math.abs(y) / steep / m, 0, 1); mix([255, 250, 232], shore * 0.9); } else mix(-y > 45 ? [150, 190, 235] : [6, 44, 78], line * (-y > 45 ? 0.3 : 0.34)); }
    if (R && !home && R.roof(x, z) < 100) { const rim = R.roof(x + 1.6, z) > 100 || R.roof(x - 1.6, z) > 100 || R.roof(x, z + 1.6) > 100 || R.roof(x, z - 1.6) > 100; mix(ICE, rim ? 0.95 : 0.6); }
    const out = beyond(id, x, z); if (out > 0) mix(VOID, 0.66 + 0.3 * smooth(0, 40, out)); const q = (j * n + i) * 4; px[q] = r; px[q + 1] = e; px[q + 2] = b; px[q + 3] = 255;
  } }
  g.putImageData(img, 0, 0);
  if (R?.stacks.length) { g.save(); g.fillStyle = `rgb(${crag.map((c) => Math.round(c * 0.8)).join(',')})`; g.strokeStyle = 'rgba(255,250,232,.9)'; g.lineWidth = 0.9; for (const p of R.stacks) { g.beginPath(); g.ellipse((p.x - x0) / m, (p.z - z0) / m, (p.s[0] * 1.05) / m, (p.s[2] * 1.05) / m, -(p.yaw ?? 0), 0, TAU); g.fill(); g.stroke(); } g.restore(); }
  if (R?.ice.length) { g.save(); g.fillStyle = 'rgba(228,243,250,.7)'; g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 0.9; for (const p of R.ice) { if (beyond(id, p.x, p.z) > 0) continue; g.beginPath(); g.ellipse((p.x - x0) / m, (p.z - z0) / m, (p.s[0] * 0.95) / m, (p.s[2] * 0.95) / m, -(p.yaw ?? 0), 0, TAU); g.fill(); g.stroke(); } g.restore(); }
  rest(); return { region: id, canvas, x: x0, z: z0, m, edges: edgesOf(id), shallow, deep, step, took };
}

/** How far from the middle the edge is, going this way. */
function rim(id: RegionId, dx: number, dz: number) { let a = 90, b = 260; if (id !== HOME_REGION) return BORDER; for (let i = 0; i < 18; i++) { const c = (a + b) / 2; if (beyond(id, CENTRE.x + dx * c, CENTRE.z + dz * c) > 0) b = c; else a = c; } return b; }
function edgesOf(id: RegionId): Chart['edges'] {
  const start = (-3 * Math.PI) / 4, S = 48; return (['N', 'E', 'S', 'W'] as const).map((way, q) => { const path = new Path2D(); for (let i = 0; i <= S; i++) { const a = start + ((q + i / S) * Math.PI) / 2, dx = Math.cos(a), dz = Math.sin(a), r = rim(id, dx, dz); path[i ? 'lineTo' : 'moveTo'](CENTRE.x + dx * r, CENTRE.z + dz * r); } return { way, to: REGIONS[id].next[way], path }; });
}

/** Straight on from here: which sea that leads to, and how far off it begins. */
export function ahead(id: RegionId, x: number, z: number, yaw: number): { to: SeaId; way: Compass; metres: number } {
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw); let d = 0; while (d < 420 && beyond(id, x + dx * d, z + dz * d) < 0) d += 3; const way = compassOf(x + dx * d - CENTRE.x, z + dz * d - CENTRE.z); return { to: REGIONS[id].next[way], way, metres: d };
}
