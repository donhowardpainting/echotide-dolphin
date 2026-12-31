import { isCountry } from '../core/countries';
import { ALL_FORMS, type FormId, type RungId } from '../core/forms';

const KEY = 'echotide.v1';
export interface JournalData { best: number; everForms: FormId[]; chain: number; leap: number; score: number; possessed: number; breaches: number; tricks: number; arches: number; strikes: number; countries: string[]; forms: FormId[] }
interface Saved { best: number; forms: FormId[]; chain: number; leap: number }
/** Light bookkeeping: it notices what you do and never tells you what to do. */
export class Journal {
  score = 0; possessed = 0; breaches = 0; tricks = 0; countries = new Set<string>(); arches = 0; forms = new Set<FormId>(['dolphin']); /** Blows landed as a predator. */ strikes = 0; chain: RungId[] = []; bestChain = 0; bestLeap = 0; private chainT = 0; best = 0; everForms = new Set<FormId>(); isBest = false;
  /** Told every time a form is entered. */ onInhabit = (_: FormId) => {};
  constructor() { try { const s = (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Partial<Saved>, num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0); this.best = num(s.best); this.bestChain = num(s.chain); this.bestLeap = num(s.leap); (Array.isArray(s.forms) ? s.forms : []).filter((f) => ALL_FORMS.includes(f)).forEach((f) => this.everForms.add(f)); } catch { /* private mode */ } }
  private save() { try { localStorage.setItem(KEY, JSON.stringify({ best: this.best, forms: [...this.everForms], chain: this.bestChain, leap: this.bestLeap } satisfies Saved)); } catch { /* private mode */ } }
  /** For a save file: this session exactly, and the records of every other. */
  get data(): JournalData { return { best: this.best, everForms: [...this.everForms], chain: this.bestChain, leap: this.bestLeap, score: this.score, possessed: this.possessed, breaches: this.breaches, tricks: this.tricks, arches: this.arches, strikes: this.strikes, countries: [...this.countries], forms: [...this.forms] }; }
  /** Records only ever rise; the session becomes the one that was saved. */
  absorb(raw: unknown) {
    const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, num = (k: string) => { const v = Number(o[k]); return Number.isFinite(v) && v > 0 ? v : 0; }, forms = (k: string) => (Array.isArray(o[k]) ? (o[k] as FormId[]).filter((f) => ALL_FORMS.includes(f)) : []);
    this.best = Math.max(this.best, num('best')); this.bestChain = Math.max(this.bestChain, num('chain')); this.bestLeap = Math.max(this.bestLeap, num('leap')); for (const f of forms('everForms')) this.everForms.add(f); for (const k of ['score', 'possessed', 'breaches', 'tricks', 'arches', 'strikes'] as const) this[k] = num(k);
    this.countries = new Set(Array.isArray(o.countries) ? o.countries.filter((c): c is string => isCountry(c as string)) : []); const f = forms('forms'); this.forms = new Set(f.length ? f : ['dolphin']); this.isBest = false; this.save();
  }
  add(n: number) { this.score += Math.round(n); if (this.score > this.best) { this.best = this.score; this.isBest = true; } this.save(); }
  /** @returns true the first time this session. */
  inhabit(f: FormId) { const first = !this.forms.has(f); this.forms.add(f); this.everForms.add(f); this.add(first ? 250 : 25); this.onInhabit(f); return first; }
  /** Every form inhabited this session, in the order it was discovered. */
  get history(): FormId[] { return [...this.forms]; }
  leap(h: number) { this.breaches++; if (h > this.bestLeap) this.bestLeap = h; }
  /** Abilities used at different scales within a minute ring together. */
  resonate(r: RungId) { if (this.chainT <= 0) this.chain = []; if (!this.chain.includes(r)) { this.chain.push(r); if (this.chain.length > 1) this.add(60 * this.chain.length); this.chainT = 60; this.bestChain = Math.max(this.bestChain, this.chain.length); this.save(); return this.chain.length; } return 0; }
  step(dt: number) { this.chainT -= dt; if (this.chainT < 0) this.chain = []; }
  reset() { this.score = 0; this.possessed = this.breaches = this.tricks = this.arches = this.strikes = 0; this.countries.clear(); this.forms = new Set<FormId>(['dolphin']); this.chain = []; this.chainT = 0; this.isBest = false; }
}
