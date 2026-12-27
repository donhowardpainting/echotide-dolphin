import { Color, Group, Vector3 } from 'three';
import type { Country, CountryId } from '../core/countries';
import { noise2, rng, TAU } from '../core/math';
import { BLOSSOMS, flower, LAND, landmark, palm, shrub, spruce } from './landGeo';
import type { Dome, Flora } from './Flora';
import { COVE_Z, inland, ISLE, walkInland } from './islandShape';
import { boulder, BUMP, grass, P, scatter, SWAY } from './scatter';
import type { Terrain } from './Terrain';

interface Coast { solid: Group; soft: Group; domes: Dome[]; perches: Vector3[]; meadow: Vector3; beach: Vector3 }
const WHITE = [new Color('#ffffff')], tmp = new Vector3();
const ROCK = `vec4 a = texture(uNoise, vO.xz * .7 + vO.y * .4 + vTint.r), b = texture(uNoise, vO.zy * 1.9); alb = uLand[1] * (.55 + .8 * a.g + .4 * b.g) * vTint; alb = mix(alb, uLand[2] * .5, smoothstep(.52, .70, b.r) * smoothstep(.9, 2.2, vW.y) * .8); float wetl = smoothstep(.7, -.1, vW.y); alb *= mix(1., .48, wetl); gloss = mix(.05, .5, wetl); ${BUMP('1.8', '1.5')} ao = .5 + .5 * smoothstep(-.5, .4, vO.y);`;
const TURF = `alb = mix(uLand[2] * .45, uLand[2] * 1.5 + vec3(.07, .08, .0), vUv.y) * vTint; sss = .9; ao = .45 + .55 * vUv.y;`;

/** Dresses whichever coast the terrain has been sculpted into. Each country is grown once, then kept. */
export class Island {
  readonly meadow = new Vector3(); readonly beach = new Vector3(); perches: Vector3[] = []; private coasts = new Map<CountryId, Coast>(); private now: Coast | null = null;
  constructor(private root: Group, private statics: Group, private ter: Terrain, private flora: Flora, private seed: number, private q: number) {}

  /** Call after `Terrain.sculpt(c)`. */
  show(c: Country) {
    if (this.now) this.now.solid.visible = this.now.soft.visible = false;
    let k = this.coasts.get(c.id); if (!k) { k = this.grow(c); this.coasts.set(c.id, k); this.statics.add(k.solid); this.root.add(k.soft); }
    k.solid.visible = k.soft.visible = true; this.now = k; this.flora.setShore(k.domes); this.meadow.copy(k.meadow); this.beach.copy(k.beach); this.perches = k.perches;
  }

  private grow(c: Country): Coast {
    const R = rng(this.seed ^ (0xc0a57 + c.lat * 977)), ter = this.ter, q = this.q, n = (v: number) => Math.round(v * q), p = c.plants, solid = new Group(), soft = new Group(), domes: Dome[] = [], perches: Vector3[] = [];
    const at = (u: number) => { const w = walkInland(c, u); return new Vector3(w.x, ter.height(w.x, w.z), w.z); }, meadow = at(9.5), beach = at(2.2);
    const spots = (count: number, u0: number, u1: number, steep: number, bias = 1, ok: (x: number, z: number, u: number) => boolean = () => true) => {
      const o: Vector3[] = []; for (let g = 0; o.length < count && g < count * 50; g++) { const a = R() * TAU, r = Math.pow(R(), bias * 0.5) * 1.1, x = ISLE.x + Math.cos(a) * r * c.island.rx, z = ISLE.z + Math.sin(a) * r * c.island.rz, u = inland(c, x, z); if (u < u0 || u > u1 || ter.slope(x, z, tmp).length() > steep || !ok(x, z, u)) continue; o.push(new Vector3(x, ter.height(x, z), z)); } return o;
    };
    const open = (x: number, z: number, r: number) => Math.hypot(x - meadow.x, z - meadow.z) > r && !(x > meadow.x - 2 && Math.abs(z - COVE_Z) < 4.5);
    const glade = (count: number, r: number) => Array.from({ length: count }, () => { const a = R() * TAU, d = Math.sqrt(R()) * r, x = meadow.x + Math.cos(a) * d, z = meadow.z + Math.sin(a) * d; return new Vector3(x, ter.height(x, z), z); });
    const evenly = (s0: number, s1: number) => () => { const s = s0 + R() * (s1 - s0); return [s, s, s] as [number, number, number]; };

    // Boulders gather on the headlands and leave the cove clear.
    const rocks = spots(n(p.rock), -7, 6, 9, 0.7, (x, z) => Math.abs(z - COVE_Z) > 9 || x < -90);
    scatter(solid, boulder(q > 0.7 ? 8 : 5, 0.36, 21), { frag: ROCK }, rocks, (v) => { const r = 0.4 + Math.pow(R(), 2.2) * 2.5; domes.push({ x: v.x, y: v.y - r * 0.12, z: v.z, r: r * 0.86 }); P.y -= r * 0.12; return [r * (0.9 + R() * 0.4), r * (0.7 + R() * 0.4), r]; }, { cols: WHITE, R });
    const palms = [...spots(Math.ceil(n(p.palm) * 0.7), 6, 17, 0.5, 0.6, (x, z) => open(x, z, 6)), ...spots(n(p.palm * 0.3), 15, 40, 0.55, 1, (x, z) => open(x, z, 6) && ter.height(x, z) < 13)];
    if (palms.length) for (let v = 0; v < 2; v++) scatter(solid, palm(R, q), LAND, palms.filter((_, i) => i % 2 === v), evenly(0.8, 1.35), { cols: WHITE, R, lean: 0.10 });
    if (p.spruce) scatter(solid, spruce(R), LAND, spots(n(p.spruce), 10, 44, 0.95, 1, (x, z) => open(x, z, 9) && noise2(x * 0.08, z * 0.08) > -0.25), evenly(0.6, 1.5), { cols: WHITE, R, lean: 0.03 });
    scatter(solid, shrub(R), LAND, spots(n(p.shrub), 7, 42, 0.8, 0.8, (x, z) => open(x, z, 4.5)), evenly(0.8, 2.3), { cols: WHITE, R, lean: 0.12 });

    // The flower glade: the insects' whole country.
    const plants = [...glade(n(p.flower * 0.62), 8.5), ...spots(n(p.flower * 0.38), 7, 26, 0.6)]; let order = 0;
    scatter(soft, flower(R), LAND, plants, (v) => { const s = 0.8 + R() * 0.75; if (order++ < 60) perches.push(new Vector3(v.x, v.y + (BLOSSOMS[0][1] + 0.07) * s, v.z)); return [s, s, s]; }, { cols: p.blooms.map((h) => new Color(h)), R, lean: 0.05 });
    const turf = [...glade(n(p.grass * 3.2), 10), ...spots(n(p.grass * 1.6), 6, 40, 0.8)];
    scatter(soft, grass(R), { side: LAND.side, world: SWAY('.75').replace('.9 * sin(a)', '.12 * sin(a)').replace('.35 * sin(a * 2.3', '.06 * sin(a * 2.3').replace('.6 * cos', '.08 * cos'), frag: TURF, noShadow: true }, turf, evenly(0.8, 1.9), { cols: ['#ffffff', '#e8ecc0', '#cfe0b0'].map((h) => new Color(h)), R, lean: 0.2 });
    // Shells and pebbles along the strand line.
    scatter(soft, boulder(1, 0.24, 5), { frag: `alb = vTint * (.7 + .5 * texture(uNoise, vO.xz + vW.xz).g); gloss = .12; ao = .6 + .4 * vO.y;`, noShadow: true }, spots(n(500), -1.5, 5, 9, 0.5), () => { const s = 0.012 + Math.pow(R(), 4) * 0.10; return [s * 1.3, s * 0.7, s]; }, { cols: ['#EAD9BE', '#D9B79A', '#F3EDE2', '#B9A48A', '#E7B7A0'].map((h) => new Color(h)), R, lean: 0.5 });

    const [u, z] = ({ lighthouse: [11, -40], torii: [-3.2, COVE_Z - 5], cabin: [-1.5, 12], boat: [1.6, COVE_Z + 9], tower: [5, 11] } as const)[c.landmark], w = walkInland(c, u, z), y = c.landmark === 'torii' || c.landmark === 'cabin' ? 0 : ter.height(w.x, z);
    const mark = scatter(solid, landmark(c.landmark), LAND, [new Vector3(w.x, y, z)], () => [1, 1, 1], { cols: WHITE, R: () => 0 }); if (mark) mark.frustumCulled = false;
    for (const g of [solid, soft]) for (const m of g.children) { const im = m as NonNullable<ReturnType<typeof scatter>>; im.computeBoundingSphere(); if (im.boundingSphere) im.boundingSphere.radius += 1; im.frustumCulled = true; }
    return { solid, soft, domes, perches, meadow, beach };
  }
}
