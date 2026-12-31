import { fbm2, lerp, noise2, smooth } from '../core/math';
import { inRegion } from '../core/discoveries';
import { shapeAway } from '../wonders/ground';
import { CENTRE, OPEN, type RegionId, type SeaId } from '../core/regions';
import { openGround } from './OpenSea';

export interface Ground { y: number; rock: number }
export type GroundFn = (x: number, z: number) => Ground;
type Away = Exclude<SeaId, 'caribbean'>;
const roll = (u: number, v: number, s: number) => 1.4 * noise2(u * 0.03 + s, v * 0.03) + 0.5 * noise2(u * 0.11, v * 0.11 + s) + 0.18 * noise2(u * 0.33 + s, v * 0.33);
/** A drop with ledges in it: 0 at the lip, 1 at the foot. */
const fall = (d: number, w: number, u: number, v: number) => { const k = smooth(0, w, d + 6 * noise2(u * 0.05, v * 0.05) + 2 * noise2(u * 0.14, v * 0.14)); return k + 0.045 * Math.sin(k * 26 + 3 * noise2(u * 0.04, v * 0.04)) * 4 * k * (1 - k); };
/** The middle line of the trench. */
export const trenchX = (v: number) => 10 * Math.sin(v * 0.03);
/** Half sizes of each terrace of the stepped pyramid, and the height of one, metres. */
export const STEPS: readonly [number, number][] = [[15, 11.5], [12.2, 9.2], [9.2, 7], [6.4, 5], [3.6, 3]], STEP = 2.3;

/** Seabeds, measured from the middle of the region: u east, v south. */
const GROUNDS: Record<Away, (u: number, v: number) => Ground> = {
  chesapeake(u, v) {
    const ch = Math.abs(u - 14 * Math.sin(v * 0.03) - 2), bar = smooth(0.05, 0.42, noise2(u * 0.045 + 8, v * 0.06)); let y = -16.6 + roll(u, v, 4) * 0.8 - 7 * smooth(13, 3, ch) + 2.4 * bar * smooth(8, 16, ch), rock = bar * 0.42;
    /* the cliffs: a stepped face of old seabed, laid down in bands */ const d = -v - 60 + 5 * noise2(u * 0.05, 2), up = smooth(0, 12, d) * smooth(40, 24, d); if (up > 0) { const t = up * 5, s = (Math.floor(t) + smooth(0.55, 1, t % 1)) / 5; y = lerp(y, -5.8 + 0.8 * noise2(u * 0.08, v * 0.08), s); rock = Math.max(rock, smooth(0.02, 0.3, up)); } return { y, rock };
  },
  mediterranean(u, v) { const h = noise2(u * 0.026 + 3, v * 0.026 + 1), k = smooth(0.12, 0.5, h); let y = -25.5 + roll(u, v, 9) + 7.5 * k + 1.2 * fbm2(u * 0.12, v * 0.12, 3) * k - 14 * smooth(24, 88, u + 8 * noise2(v * 0.04, 5)); y += 9 * smooth(-66, -88, v) * (0.6 + 0.4 * noise2(u * 0.06, 4)); return { y, rock: Math.max(smooth(0.1, 0.4, h), smooth(-62, -76, v)) }; },
  pacific(u, v) {
    const c = Math.abs(u - 6 - 9 * Math.sin(v * 0.045)), wall = smooth(9, 24, c); let y = -37 + roll(u, v, 15) + wall * 5 * smooth(0.0, 0.4, noise2(u * 0.05 + 2, v * 0.05)) + wall * 1.5 * fbm2(u * 0.1, v * 0.1, 3), rock = wall * smooth(0.0, 0.35, noise2(u * 0.05 + 2, v * 0.05));
    const k = fall(u - 46, 46, u, v); y = lerp(y, -135 + 3 * noise2(u * 0.03, v * 0.03), k); return { y, rock: Math.max(rock, smooth(0.01, 0.1, k) * smooth(1, 0.9, k)) };
  },
  antarctica(u, v) { let y = -31 + roll(u, v, 22) - 12 * smooth(8, 52, u) + 3 * smooth(0.1, 0.5, noise2(u * 0.04, v * 0.04 + 7)), rock = smooth(0.1, 0.4, noise2(u * 0.04, v * 0.04 + 7)) * 0.8; const k = fall(v - 60, 44, u, v); y = lerp(y, -125 + 3 * noise2(u * 0.03, v * 0.03), k); return { y, rock: Math.max(rock, smooth(0.01, 0.1, k) * smooth(1, 0.9, k)) }; },
  arctic(u, v) { const h = noise2(u * 0.034 + 6, v * 0.034 + 3), y = -32.5 + roll(u, v, 31) + 6 * smooth(0.1, 0.55, h) - 27 * smooth(-52, -96, v + 7 * noise2(u * 0.05, 1)); return { y, rock: Math.max(smooth(0.08, 0.36, h), smooth(-52, -60, v) * smooth(-98, -86, v)) }; },
  'great-barrier-reef'(u, v) { const h = noise2(u * 0.05 + 11, v * 0.05 + 2), k = smooth(0.1, 0.36, h), y = -20.5 + roll(u, v, 41) * 0.8 + 9 * k + 1.1 * fbm2(u * 0.2, v * 0.2, 3) * k - 11 * smooth(66, 104, Math.hypot(u, v)); return { y, rock: smooth(0.06, 0.24, h) }; },
  'mariana-trench'(u, v) { const d = Math.abs(u - trenchX(v)), k = 1 - fall(d - 15, 50, u + 40, v); return { y: lerp(-34 + 2.2 * roll(u, v, 51), -161 + 2.4 * roll(u, v, 5), k), rock: Math.max(0.35 + 0.4 * noise2(u * 0.05, v * 0.05), smooth(0.02, 0.12, k) * smooth(1, 0.9, k)) }; },
};

/** The ground of a region in the world's own coordinates, with a level place under every landmark. Null for the home reef, which has its own. */
export function groundOf(id: RegionId): GroundFn | null {
  if (id === 'caribbean') return null; if (id === OPEN) return openGround; const f = GROUNDS[id], pads = inRegion(id).filter((d) => d.pad > 0);
  return (x, z) => {
    const u = x - CENTRE.x, v = z - CENTRE.z, o = f(u, v); shapeAway(id, u, v, o); for (const p of pads) { const du = u - p.at[0], dv = v - p.at[1], d = Math.hypot(du, dv), k = smooth(p.pad * 1.35, p.pad * 0.62, d + 2 * noise2(u * 0.12, v * 0.12)); if (k <= 0) continue; o.y = lerp(o.y, -(p.depth + p.rise) + 0.18 * noise2(u * 0.25, v * 0.25), k); o.rock = lerp(o.rock, id === 'mariana-trench' ? 0.7 : 0.12, k);
      /* the pyramid is a hill as far as a swimmer is concerned */ if (p.id === 'yonaguni-pyramid') STEPS.forEach(([a, b], i) => { if (Math.abs(du) < a - 0.7 && Math.abs(dv) < b - 0.7) o.y = -(p.depth + p.rise) + (i + 1) * STEP - 0.25; }); }
    return o;
  };
}
