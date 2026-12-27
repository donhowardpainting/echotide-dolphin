import type { Country } from '../core/countries';
import { lerp, noise2, smooth } from '../core/math';

/** The coast stands 60 m west of the reef; its eastern cove opens straight onto the coral. */
export const ISLE = { x: -100, z: -16 } as const;
export const COVE_Z = -10;
/** Everything west of this may be re-sculpted when the country changes. */
export const FOOTPRINT = { x0: -188, x1: -22, z0: -116, z1: 84 } as const;

/** Metres inland from the waterline: negative offshore. */
export function inland(c: Country, x: number, z: number) {
  const { rx, rz } = c.island, dx = (x - ISLE.x) / rx, dz = (z - ISLE.z) / rz;
  const cove = Math.exp(-(((z - COVE_Z) / 13) ** 2)) * smooth(0.2, 0.75, dx);
  const d = Math.hypot(dx, dz) + 0.13 * noise2(x * 0.035 + rz, z * 0.035) + 0.045 * noise2(x * 0.11, z * 0.11 + rx) + 0.17 * cove;
  return (1 - d) * Math.min(rx, rz);
}
/** True where no country leaves room for coral. */
export const nearShore = (x: number, z: number) => Math.hypot((x - ISLE.x) / 44, (z - ISLE.z) / 60) < 1.62;

export function islandHeight(c: Country, x: number, z: number, base: number): { y: number; rock: number } | null {
  const u = inland(c, x, z); if (u < -30) return null;
  const I = c.island, fold = I.crag * (9 * (0.5 - Math.abs(noise2(x * 0.085 + 2, z * 0.085))) + 3 * noise2(x * 0.24, z * 0.24)); // buttresses and gullies push the cliff line in and out
  const inside = smooth(I.from, I.to, u + fold - 3 * I.crag + 7 * noise2(x * 0.045 + 9, z * 0.045));
  let y = u < 0 ? u * 0.3 : I.shelf * (1 - Math.exp(-u / 7)) + u * 0.012;
  y += 0.2 * noise2(x * 0.23, z * 0.23) * smooth(1, 7, u);
  y += I.hill * inside * (0.78 + 0.6 * noise2(x * 0.04 + 3, z * 0.04));
  if (I.crag) { // ledges and buttresses
    const rib = 0.5 - Math.abs(noise2(x * 0.075 + 5, z * 0.075)), ledge = Math.sin(y * 0.55 + 3 * noise2(x * 0.06, z * 0.06));
    y += I.crag * inside * (rib * 15 - 5 + ledge * 1.3 + 2.4 * noise2(x * 0.21, z * 0.21));
  }
  for (const [px, pz, h, r] of I.peaks) { const d = Math.hypot(x - px, z - pz) / r + 0.22 * noise2(x * 0.12, z * 0.12); y += h * smooth(1.25, 0.25, d) * (1 + 0.12 * noise2(x * 0.3, z * 0.3)); }
  return { y: lerp(base, y, smooth(-30, -10, u)), rock: 0 };
}
/** First point at least `u` metres inland, walking in from the reef along the cove. */
export function walkInland(c: Country, u: number, z = COVE_Z) { let x = -40; while (x > -140 && inland(c, x, z) < u) x -= 0.5; return { x, z }; }
