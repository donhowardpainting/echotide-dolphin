import { LINES, type StageDef } from '../animals/LifeStages';
import type { CamoPattern, CamoState } from '../animals/OctopusCamo';
import { FORMS } from '../core/forms';

/*
 * What a body is wearing, as the few characters that go over the wire, and what those of somebody else come to. Whatever arrives is only ever
 * looked up here and never shown: a changed client could put words in it.
 */
export type Rgb = [number, number, number];
export interface Look { hidden: boolean; paint: { a: Rgb; b: Rgb; pattern: CamoPattern; rough: number } | null }
const HEX = /^#[0-9a-f]{6}$/i, WORN = /^(solid|mottled|striped|disruptive|bioluminescent):(#[0-9a-f]{6}):([01](?:\.\d{1,2})?)$/i, HIDDEN = 'hidden';

/** Painted skin is sent as the paint; anyone else out of sight is only hidden. */
export function wear(camo: CamoState | null, factor: number, dye: string): { camo: string; color: string } {
  if (camo?.active) return { color: camo.color1, camo: `${camo.pattern}:${camo.color2}:${camo.papillae.toFixed(2)}` }; return { color: dye, camo: factor > 0.6 ? HIDDEN : '' };
}
/** A colour as the shaders want it, or null if it is not one. */
export const rgb = (v: string): Rgb | null => (HEX.test(v) ? ([1, 3, 5].map((i) => Math.pow(parseInt(v.slice(i, i + 2), 16) / 255, 2.2)) as Rgb) : null);
export function look(camo: string, color: string): Look { const m = WORN.exec(camo), a = rgb(color), b = m && rgb(m[2]); return { hidden: camo === HIDDEN, paint: m && a && b ? { a, b, pattern: m[1].toLowerCase() as CamoPattern, rough: Math.min(1, Number(m[3])) } : null }; }

/** The age somebody is, if it is one that has a body of its own. */
export const ageOf = (form: string, stage: string): StageDef | null => Object.values(LINES).find((l) => l.form === form)?.stages.find((s) => s.id === stage && s.body) ?? null;
/** What to call them, in our words. */
export const speciesOf = (form: string, stage: string): string => ageOf(form, stage)?.name ?? (Object.hasOwn(FORMS, form) && form !== 'custom' ? FORMS[form as keyof typeof FORMS].name : form === 'custom' ? 'Lab Creature' : form ? 'Sea creature' : 'Just arrived');
