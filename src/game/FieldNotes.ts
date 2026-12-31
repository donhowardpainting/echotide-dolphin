import { customFact, FACTS, type Deed, type Fact, type Note } from '../core/facts';
import { ALL_FORMS, type FormId } from '../core/forms';
import { profile, SPECIMEN } from '../core/genome';

const KEY = 'echotide.notes';
/** The entry for any species, including the one that did not exist until you built it. */
export const factOf = (f: FormId): Fact => (f === 'custom' ? customFact(SPECIMEN.genome, profile(SPECIMEN.genome)) : FACTS[f]);
export interface Page { note: Note; done: boolean }

/** What you have learned by doing. A note is written the first time you do the thing it explains. */
export class FieldNotes {
  private readonly got = new Set<string>(); private readonly fresh = new Set<FormId>(); onUnlock = (_: FormId, __: Note) => {};
  constructor() { try { const s = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown; if (Array.isArray(s)) for (const k of s) if (typeof k === 'string') this.got.add(k); } catch { /* private mode */ } }
  private save() { try { localStorage.setItem(KEY, JSON.stringify([...this.got])); } catch { /* private mode */ } }
  /** For a save file. Taking one in only ever adds pages. */ get data() { return [...this.got]; }
  absorb(raw: unknown) { if (!Array.isArray(raw)) return; const real = new Set(ALL_FORMS.flatMap((f) => factOf(f).notes.map((n) => `${f}:${n.on}`))); for (const k of raw) if (real.has(k)) this.got.add(k); this.save(); }
  /** @returns the notes this deed has just written. */
  deed(d: Deed, f: FormId): Note[] {
    const out = factOf(f).notes.filter((n) => n.on === d && !this.got.has(`${f}:${d}`)); if (!out.length) return out; this.got.add(`${f}:${d}`); this.fresh.add(f); this.save(); for (const n of out) this.onUnlock(f, n); return out;
  }
  pages(f: FormId): Page[] { return factOf(f).notes.map((note) => ({ note, done: this.got.has(`${f}:${note.on}`) })); }
  count(f: FormId) { const p = this.pages(f); return { done: p.filter((n) => n.done).length, of: p.length }; }
  /** Something new to read about this one. */ unread(f: FormId) { return this.fresh.has(f); } read(f: FormId) { this.fresh.delete(f); }
  /** A new design has nothing written about it yet. */
  forget(f: FormId) { for (const k of [...this.got]) if (k.startsWith(`${f}:`)) this.got.delete(k); this.save(); }
  get summary() { const unlocked: string[] = []; let total = 0; for (const f of ALL_FORMS) for (const p of this.pages(f)) { total++; if (p.done) unlocked.push(`${f}:${p.note.on}`); } return { unlocked, count: unlocked.length, total }; }
}
