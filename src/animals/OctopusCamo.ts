import { Vector3, type Vector4 } from 'three';
import { presence, BIOMES } from '../core/biomes';
import { clamp, damp, lerp, smooth } from '../core/math';
import type { Creature } from '../creatures/Creature';
import type { Game } from '../game/Game';

export type CamoPattern = 'solid' | 'mottled' | 'striped' | 'disruptive' | 'bioluminescent';
export type Substrate = 'sand' | 'coral' | 'kelp' | 'rock' | 'open';
type RGB = [number, number, number];
export const PATTERNS: readonly [CamoPattern, string][] = [['solid', 'Solid'], ['mottled', 'Mottled'], ['striped', 'Striped'], ['disruptive', 'Disruptive'], ['bioluminescent', 'Bio flash']];
/** Colours to choose from by hand: a name, how it looks on the button, and the pair of skins it stands for. */
export const COLOURS: readonly { id: string; name: string; chip: string; a: RGB; b: RGB }[] = [
  { id: 'sand', name: 'Sand', chip: '#D9BE8C', a: [0.66, 0.52, 0.32], b: [0.40, 0.29, 0.17] }, { id: 'coral', name: 'Coral', chip: '#E0796B', a: [0.60, 0.20, 0.17], b: [0.78, 0.50, 0.30] },
  { id: 'kelp', name: 'Kelp', chip: '#7C8A3A', a: [0.20, 0.23, 0.06], b: [0.40, 0.33, 0.08] }, { id: 'rock', name: 'Dark rock', chip: '#6B655C', a: [0.20, 0.18, 0.15], b: [0.36, 0.30, 0.25] },
  { id: 'blue', name: 'Open water', chip: '#3E9FC0', a: [0.05, 0.28, 0.42], b: [0.12, 0.46, 0.58] }, { id: 'violet', name: 'Violet', chip: '#8B62D6', a: [0.24, 0.10, 0.46], b: [0.55, 0.26, 0.62] },
  { id: 'ember', name: 'Ember red', chip: '#C23A2B', a: [0.46, 0.05, 0.03], b: [0.72, 0.24, 0.08] }, { id: 'pearl', name: 'Pearl', chip: '#EDE8DD', a: [0.78, 0.74, 0.68], b: [0.52, 0.50, 0.50] },
];
/** What each ground asks for: a pattern, how rough the skin should stand, and how well the other patterns would do there. */
const GROUND: Record<Substrate, { name: string; pattern: CamoPattern; rough: number; suits: Partial<Record<CamoPattern, number>> }> = {
  sand:  { name: 'Sand', pattern: 'mottled', rough: 0.22, suits: { mottled: 1, solid: 0.8, disruptive: 0.6, striped: 0.35 } }, coral: { name: 'Coral', pattern: 'disruptive', rough: 1, suits: { disruptive: 1, mottled: 0.85, striped: 0.5, solid: 0.3 } },
  kelp:  { name: 'Kelp', pattern: 'striped', rough: 0.6, suits: { striped: 1, disruptive: 0.75, mottled: 0.7, solid: 0.4 } }, rock: { name: 'Dark rock', pattern: 'mottled', rough: 0.9, suits: { mottled: 1, disruptive: 0.9, striped: 0.45, solid: 0.4 } },
  open:  { name: 'Open water', pattern: 'solid', rough: 0, suits: { solid: 1, bioluminescent: 0.35, mottled: 0.5, striped: 0.4, disruptive: 0.35 } },
};
/** What `set` understands. Everything is optional, and what it does not know it leaves alone. */
export interface CamoInput { on?: boolean; auto?: boolean; sample?: boolean; color?: string | readonly number[]; color2?: string | readonly number[]; pattern?: string; papillae?: boolean | number | 'smooth' | 'bumpy' }
export interface CamoState { active: boolean; auto: boolean; substrate: Substrate; ground: string; color: string; color1: string; color2: string; pattern: CamoPattern; papillae: number; bumpy: boolean; /** The skin as it is drawn at this moment, on its way there. */ shown: { color: RGB; color2: RGB; papillae: number; mix: number }; match: number; camouflageMatch: number }
export interface Swatch { kind: Substrate; a: RGB; b: RGB }

const OUT = new Vector3(), hex = (c: readonly number[]) => '#' + c.map((v) => Math.round(clamp(Math.pow(clamp(v, 0, 1), 1 / 2.2), 0, 1) * 255).toString(16).padStart(2, '0')).join('');
const parse = (v: string | readonly number[]): RGB | null => { if (typeof v !== 'string') return v.length >= 3 && v.every(Number.isFinite) ? [clamp(v[0], 0, 1), clamp(v[1], 0, 1), clamp(v[2], 0, 1)] : null; const m = /^#?([0-9a-f]{6})$/i.exec(v); return m ? ([0, 2, 4].map((i) => Math.pow(parseInt(m[1].slice(i, i + 2), 16) / 255, 2.2)) as RGB) : null; };
/** How far apart two colours look, roughly: the square root stands in for the eye. */
const apart = (a: RGB, b: RGB) => Math.hypot(Math.sqrt(a[0]) - Math.sqrt(b[0]), Math.sqrt(a[1]) - Math.sqrt(b[1]), Math.sqrt(a[2]) - Math.sqrt(b[2]));

/**
 * An octopus tastes light with its skin. It looks at whatever is under it and beside it, takes the colours, lays a pattern over them and
 * raises its papillae to the same roughness; or it wears whatever you tell it to, and `match` says how well that is going.
 */
export class OctopusCamo {
  on = false; auto = true; colour = 'sand'; pattern: CamoPattern = 'mottled'; rough = 0.2; /** 0..1: how hard the player's octopus is to pick out from what it is on. */ match = 0; ground: Swatch = { kind: 'sand', a: [0.66, 0.52, 0.32], b: [0.40, 0.29, 0.17] };
  private a: RGB = [0.66, 0.52, 0.32]; private b: RGB = [0.40, 0.29, 0.17]; private look = 0; private who: Creature | null = null; private readonly old = new Set<Creature>();
  constructor(private readonly g: Game) {}
  private get body(): Creature | null { const g = this.g; return g.dir.world === 'ocean' && !g.fungi.inside && g.body.form === 'octopus' ? g.body : null; }

  /** What there is to look like, here. */
  sample(p: Vector3 = this.g.body.pos): Swatch {
    const R = this.g.reef, T = R.ter, L = R.country.land, h = T.height(p.x, p.z), top = R.groundAt(p.x, p.z), domes = R.abroad ? null : R.flora.near(p.x, p.z); let coral = top - h > 0.10;
    if (domes) for (const d of domes) if (Math.hypot(d.x - p.x, d.z - p.z) < d.r + 0.45 && p.y < d.y + d.r + 0.6) coral = true;
    const kelp = R.abroad ? 0 : presence(BIOMES.kelp, p.x, p.z), rock = clamp(T.rock(p.x, p.z) + 0.7 * smooth(0.5, 1.2, T.slope(p.x, p.z, OUT).length()), 0, 1);
    if (p.y - top > 1.25) return { kind: 'open', a: [0.05, 0.28, 0.42], b: [0.12, 0.46, 0.58] };
    if (coral) { const u = 0.5 + 0.5 * Math.sin(p.x * 0.9) * Math.sin(p.z * 0.8 + 1); return { kind: 'coral', a: [lerp(0.58, 0.44, u), lerp(0.22, 0.28, u), lerp(0.19, 0.14, u)], b: [lerp(0.74, 0.62, u), lerp(0.50, 0.46, u), lerp(0.34, 0.24, u)] }; }
    if (kelp > 0.35) return { kind: 'kelp', a: [0.20, 0.23, 0.06], b: [0.40, 0.33, 0.08] };
    if (rock > 0.42) return { kind: 'rock', a: [lerp(0.20, L.rock[0], 0.3), lerp(0.17, L.rock[1], 0.3), lerp(0.14, L.rock[2], 0.3)], b: [0.40, 0.30, 0.24] };
    return { kind: 'sand', a: [L.sand[0] * 0.76, L.sand[1] * 0.74, L.sand[2] * 0.76], b: [L.sand[0] * 0.44, L.sand[1] * 0.40, L.sand[2] * 0.38] };
  }
  /** The button: look, and become it. */
  blend(): boolean { const b = this.body; if (!b) return false; this.on = this.auto = true; this.wear(this.sample(b.pos)); const g = this.g; b.act = 1; g.audio.cue('shimmer', 1.4); g.feel('pulse', 0.5); g.hud.toast('Blending in', GROUND[this.ground.kind].name); return true; }
  private wear(s: Swatch) { this.ground = s; this.a = [...s.a]; this.b = [...s.b]; this.pattern = GROUND[s.kind].pattern; this.rough = GROUND[s.kind].rough; this.colour = 'surroundings'; }
  /** By hand. Choosing anything stops the skin from choosing for itself. */
  set(o: CamoInput): boolean {
    const b = this.body; if (!b) return false; if (o.on === false) { this.on = false; return true; } if (o.sample || o.auto) { this.on = this.auto = true; this.wear(this.sample(b.pos)); } else if (o.auto === false) this.auto = false;
    if (o.color !== undefined) { const c = COLOURS.find((k) => k.id === o.color), v = c ? c.a : parse(o.color); if (v) { this.on = true; this.auto = false; this.a = [...v]; this.b = c ? [...c.b] : [v[0] * 0.55, v[1] * 0.55, v[2] * 0.55]; this.colour = c?.id ?? hex(v); } }
    if (o.color2 !== undefined) { const c = COLOURS.find((k) => k.id === o.color2), v = c ? c.a : parse(o.color2); if (v) { this.on = true; this.auto = false; this.b = [...v]; } }
    if (o.pattern !== undefined) { const p = o.pattern.toLowerCase().split(' ')[0], k = PATTERNS.find(([id]) => id === p || (p.startsWith('bio') && id === 'bioluminescent')); if (k) { this.on = true; this.auto = false; this.pattern = k[0]; } }
    if (o.papillae !== undefined) { const v = o.papillae; this.on = true; this.auto = false; this.rough = v === 'smooth' || v === false ? 0 : v === 'bumpy' || v === true ? 1 : clamp(Number(v) || 0, 0, 1); }
    if (o.on) this.on = true; this.match = this.judge(b); return true;
  }
  /** How well what is worn suits where it is worn. Colour counts most, moving gives anyone away, and flashing more so. */
  private judge(b: Creature) {
    if (!this.on) return 0; const s = this.ground, G = GROUND[s.kind], hue = Math.max(0, 1 - 1.55 * Math.min(0.6 * apart(this.a, s.a) + 0.4 * apart(this.b, s.b), 0.6 * apart(this.b, s.a) + 0.4 * apart(this.a, s.b) + 0.05)), skin = 0.52 * hue + 0.26 * (G.suits[this.pattern] ?? 0) + 0.22 * (1 - Math.abs(this.rough - G.rough));
    return clamp(skin * (hue < 0.45 ? 0.35 + 1.4 * hue : 1) * (1 - 0.3 * clamp((b.speed - 0.3) / 2, 0, 1)) * (b.burst.active ? 0.6 : 1) * (b.inking > 0 ? 0.8 : 1) * (this.pattern === 'bioluminescent' ? 0.45 : 1), 0, 1);
  }
  step(dt: number) {
    const b = this.body; if (this.who !== b) { if (this.who) { this.who.match = 0; this.who.dressed = false; this.old.add(this.who); } this.who = b; this.match = 0; if (b) this.old.delete(b); }
    for (const c of this.old) { const k = c.skin.camo; k[0].w = damp(k[0].w, 0, 1.5, dt); k[1].w = damp(k[1].w, 0, 1.5, dt); if (k[0].w < 0.01) { k[0].w = k[1].w = 0; this.old.delete(c); } }
    if (!b) return; if ((this.look -= dt) < 0) { this.look = 0.25; const s = this.sample(b.pos); if (this.on && this.auto) this.wear(s); else this.ground = s; }
    const K = b.skin.camo, k = 1 - Math.exp(-2.6 * dt), put = (v: Vector4, c: RGB) => { v.x += (c[0] - v.x) * k; v.y += (c[1] - v.y) * k; v.z += (c[2] - v.z) * k; }; if (K[0].w < 0.02) { K[0].set(...this.a, K[0].w); K[1].set(...this.b, K[1].w); } put(K[0], this.a); put(K[1], this.b); K[0].w = damp(K[0].w, this.on ? 1 : 0, 2.6, dt); K[1].w = damp(K[1].w, this.on ? this.rough : 0, 2.2, dt);
    const P = this.pattern; K[2].x = damp(K[2].x, P === 'mottled' ? 1 : 0, 3, dt); K[2].y = damp(K[2].y, P === 'striped' ? 1 : 0, 3, dt); K[2].z = damp(K[2].z, P === 'disruptive' ? 1 : 0, 3, dt); K[2].w = damp(K[2].w, P === 'bioluminescent' ? 1 : 0, 3, dt); this.match = damp(this.match, this.judge(b), 4, dt); b.match = this.on ? this.match : 0; b.dressed = this.on;
  }
  reset() { this.on = false; this.auto = true; this.match = 0; for (const c of [...this.old, ...(this.who ? [this.who] : [])]) { c.match = 0; c.dressed = false; for (const v of c.skin.camo) v.w = 0; } this.old.clear(); this.who = null; }
  /** 0..1 for whoever the player is: painted skin, a body gone still on the reef, a crab under the sand, or a cloak. */
  get factor() { const g = this.g, m = g.me; if (!('hush' in m)) return g.sandbox.combat.hidden ? 0.85 : 0; const b = m as Creature; return clamp(Math.max(b.form === 'octopus' ? this.match : 0, b.dressed ? 0 : b.hush * 0.8, b.buried * 0.9, g.sandbox.combat.veiled ? 0.85 : 0), 0, 1); }
  get state(): CamoState | null { const b = this.body; if (!b) return null; const K = b.skin.camo; return { active: this.on, auto: this.on && this.auto, substrate: this.ground.kind, ground: GROUND[this.ground.kind].name, color: this.colour, color1: hex(this.a), color2: hex(this.b), pattern: this.pattern, papillae: this.rough, bumpy: this.rough > 0.5, shown: { color: [K[0].x, K[0].y, K[0].z], color2: [K[1].x, K[1].y, K[1].z], papillae: K[1].w, mix: K[0].w }, match: this.match, camouflageMatch: this.match }; }
}
