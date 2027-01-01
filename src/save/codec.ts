import { isCountry, type CountryId } from '../core/countries';
import { ALL_FORMS, FORMS, isEraWorld, WORLDS, type FormId, type OceanForm, type WorldId } from '../core/forms';
import { amend, DEFAULT_GENOME, type Biome, type Genome, type GenomeInput } from '../core/genome';
import { isRegion, type RegionId } from '../core/regions';
import type { SettingsData } from '../core/Settings';
import { isDifficulty, isMode, type Difficulty, type GameMode } from '../survival/Difficulty';
import { cleanStage, type LifeStage } from '../survival/lifeStage';
import type { SurvivalState } from '../survival/Survival';

export const VERSION = 1;
/** The progress stores, each in its own words: they check what they are given when they take it in. */
export interface Progress { world: unknown; journal: unknown; notes: unknown; mastery: unknown; collection: unknown; feats: unknown; trophies: unknown; /** Codes from before these were kept have none of them. */ micro?: unknown; levels?: unknown; quests?: unknown; den?: unknown; creatures?: unknown; microbe?: unknown; updates?: unknown }
export interface SaveData {
  v: number; /** When, in milliseconds. */ at: number; /** For the list of slots. */ label: { name: string; place: string; found: number; score: number };
  form: FormId; /** The scale you were at, and the body waiting in the sea if that was not there. */ world: WorldId; body: OceanForm; at3: [x: number, y: number, z: number]; yaw: number; pitch: number;
  country: CountryId; region: RegionId; /** The animal from the Lab, if you had let one loose. */ lab: { genome: Genome; biome: Biome } | null; lifeStage?: LifeStage;
  mode: GameMode; difficulty: Difficulty; /** The life under way, if one has begun. */ survival: SurvivalState | null; settings: Partial<SettingsData>; progress: Progress;
}
export type Parsed = { ok: true; data: SaveData } | { ok: false; error: string };

const HEAD = `ECHO${VERSION}`;
/** 32-bit FNV-1a. It is there to catch a code that was cut short or mistyped, not one that was tampered with: `parse` is what makes it safe. */
export function checksum(s: string) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36).padStart(7, '0'); }
export const pack = (s: string) => { let b = ''; for (const c of new TextEncoder().encode(s)) b += String.fromCharCode(c); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unpack = (s: string) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

/** `ECHO1.<the save, as base64url JSON>.<checksum>`: one line, safe to paste anywhere. */
export function encode(d: SaveData) { const body = pack(JSON.stringify(d)); return `${HEAD}.${body}.${checksum(HEAD + body)}`; }
/** Never throws, and never lets anything through that the game could not have written itself. */
export function decode(code: unknown): Parsed {
  const no = (error: string): Parsed => ({ ok: false, error }); if (typeof code !== 'string' || !code.trim()) return no('Paste a save code first'); const s = code.replace(/\s+/g, ''); if (s.length > 400_000) return no('That is too long to be a save code');
  const m = /^ECHO(\d+)\.([\w-]+)\.([0-9a-z]+)$/.exec(s); if (!m) return no(/^ECHO\d/.test(s) ? 'That save code is incomplete. Copy all of it and try again' : 'That is not an Echotide save code'); if (Number(m[1]) !== VERSION) return no('That code is from a different version of Echotide');
  if (checksum(HEAD + m[2]) !== m[3]) return no('That save code is damaged. Copy all of it and try again'); let raw: unknown; try { raw = JSON.parse(unpack(m[2])); } catch { return no('That save code cannot be read'); } return parse(raw);
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
export const plain = (v: unknown, most: number) => (typeof v === 'string' ? v.replace(/[<>&"'`]/g, '').slice(0, most) : '');
/** A design from outside: every part of it either known or left as it comes. */
export const genomeOf = (v: unknown): Genome => ({ ...amend(DEFAULT_GENOME, obj(v) as GenomeInput), name: plain(obj(v).name, 28) });
const isForm = (v: unknown): v is FormId => ALL_FORMS.includes(v as FormId);
const BIOMES: readonly Biome[] = ['modern-ocean', 'savanna', 'cretaceous'];

/** Keys are written into the hints on the screen, so only what could be the name of one gets through. The settings check the rest themselves. */
const prefs = (v: unknown): Partial<SettingsData> => { const o = { ...obj(v) }; if (o.bindings) o.bindings = Object.fromEntries(Object.entries(obj(o.bindings)).filter(([, k]) => typeof k === 'string' && /^[A-Za-z0-9]{1,24}$/.test(k))); return o as Partial<SettingsData>; };

function life(v: unknown): SurvivalState | null {
  if (!v || typeof v !== 'object') return null; const o = obj(v), s = obj(o.vitals), r = obj(o.run), n = (k: string) => num(r[k], 0, 1e9, 0), list = (k: string) => (Array.isArray(r[k]) ? (r[k] as unknown[]) : []).slice(0, 40);
  return { vitals: { health: num(s.health, 1, 100, 100), hunger: num(s.hunger, 0, 100, 85), stamina: num(s.stamina, 0, 100, 100) }, run: { time: n('time'), distance: n('distance'), nearMisses: Math.floor(n('nearMisses')), hits: Math.floor(n('hits')), meals: Math.floor(n('meals')), discoveries: Math.floor(n('discoveries')), seas: list('seas').map((k) => plain(k, 40)).filter(Boolean), forms: list('forms').filter(isForm) } };
}
/** Check every part of a save. What says who and where you were has to make sense; anything else that does not is left at its default. */
export function parse(raw: unknown): Parsed {
  const o = obj(raw), no = (what: string): Parsed => ({ ok: false, error: `That save is not complete: ${what} is missing or wrong` }); if (o.v !== VERSION) return { ok: false, error: 'That save is from a different version of Echotide' };
  if (!isForm(o.form)) return no('the animal'); const w = o.world as WorldId; if (!WORLDS.includes(w) && !isEraWorld(w)) return no('the world'); if (!Array.isArray(o.at3) || o.at3.length !== 3 || !o.at3.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 5000)) return no('the position'); if (!isRegion(o.region) || !isCountry(o.country as string)) return no('the sea');
  const L = obj(o.lab), lab = o.lab && BIOMES.includes(L.biome as Biome) ? { genome: genomeOf(L.genome), biome: L.biome as Biome } : null; if (o.form === 'custom' ? !lab || w !== (lab.biome === 'modern-ocean' ? 'ocean' : lab.biome) : FORMS[o.form].world !== w) return no('the world of that animal');
  const body = isForm(o.body) && (o.body === 'custom' ? lab?.biome === 'modern-ocean' : FORMS[o.body].world === 'ocean') ? (o.body as OceanForm) : 'dolphin', a = obj(o.label), p = obj(o.progress), stage = cleanStage(o.lifeStage);
  const data: SaveData = { v: VERSION, at: num(o.at, 0, 8e15, 0), label: { name: plain(a.name, 40) || FORMS[o.form].name, place: plain(a.place, 40), found: Math.floor(num(a.found, 0, 1e6, 0)), score: Math.floor(num(a.score, 0, 1e12, 0)) }, form: o.form, world: w, body, at3: [...o.at3] as SaveData['at3'], yaw: num(o.yaw, -1e4, 1e4, 0), pitch: num(o.pitch, -1.5, 1.5, 0), country: o.country as CountryId, region: o.region, lab, mode: isMode(o.mode) ? o.mode : 'explore', difficulty: isDifficulty(o.difficulty) ? o.difficulty : 'normal', survival: life(o.survival), settings: prefs(o.settings), progress: { world: p.world, journal: p.journal, notes: p.notes, mastery: p.mastery, collection: p.collection, feats: p.feats, trophies: p.trophies, micro: p.micro, levels: p.levels, quests: p.quests, den: p.den, creatures: p.creatures, microbe: p.microbe, updates: p.updates } };
  if (stage) data.lifeStage = stage; return { ok: true, data };
}
