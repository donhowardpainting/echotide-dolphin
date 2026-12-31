import { FACTS, isMicrobe, MICROBES, type FactId, type MicrobeId } from './forms';

export const MICROBE_KEY = 'echotide.microbe.v1';
export interface MicrobeData { form: MicrobeId; unlocked: MicrobeId[]; absorbed: number; divided: number; cleared: number; quests: number; best: number; hosts: string[]; facts: string[] }
const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.floor(v), 1e9) : 0);
const words = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && /^[\w-]{1,24}$/.test(s)).slice(0, 60) : []);

/** Who you can be down there and what you have done, kept in this browser, in every save and in the account. Numbers and lists only ever grow. */
export class MicrobeLog {
  private readonly d: MicrobeData = { form: 'bacterium', unlocked: ['bacterium'], absorbed: 0, divided: 0, cleared: 0, quests: 0, best: 0, hosts: [], facts: [] }; onUnlock = (_: MicrobeId) => {}; private late = 0;
  constructor() { try { this.take(JSON.parse(localStorage.getItem(MICROBE_KEY) ?? 'null'), true); } catch { /* private mode, or a damaged save */ } this.earned(true); addEventListener('pagehide', () => this.flush()); }
  private take(raw: unknown, chosen: boolean) {
    if (!raw || typeof raw !== 'object') return; const o = raw as Record<string, unknown>, d = this.d; for (const k of ['absorbed', 'divided', 'cleared', 'quests', 'best'] as const) d[k] = Math.max(d[k], count(o[k]));
    for (const id of words(o.unlocked)) if (isMicrobe(id) && !d.unlocked.includes(id)) d.unlocked.push(id); d.hosts = [...new Set([...d.hosts, ...words(o.hosts)])]; d.facts = [...new Set([...d.facts, ...words(o.facts).filter((f) => Object.hasOwn(FACTS, f))])]; if (chosen && isMicrobe(o.form) && d.unlocked.includes(o.form)) d.form = o.form;
  }
  private save() { this.late = 0; try { localStorage.setItem(MICROBE_KEY, JSON.stringify(this.d)); } catch { /* private mode */ } }
  /** Written if anything small has changed. */ flush() { if (this.late) this.save(); }
  get data(): MicrobeData { return structuredClone(this.d); }
  /** Another save, added to this one, with its choice of body. */ absorb(raw: unknown) { this.take(raw, true); this.earned(true); this.save(); }
  get form() { return this.d.form; } has(id: MicrobeId) { return this.d.unlocked.includes(id); }
  /** @returns false while it is locked. */ choose(id: MicrobeId) { if (!this.has(id)) return false; if (this.d.form !== id) { this.d.form = id; this.save(); } return true; }
  unlock(id: MicrobeId, quiet = false) { if (this.has(id)) return; this.d.unlocked.push(id); this.save(); if (!quiet) this.onUnlock(id); }
  private earned(quiet = false) { if (this.d.absorbed >= 15) this.unlock('phytoplankton', quiet); if (this.d.quests >= 1) this.unlock('leukocyte', quiet); }
  /** How far along a locked one is. */ progress(id: MicrobeId): string { return this.has(id) ? 'Unlocked' : id === 'phytoplankton' ? `${Math.min(15, this.d.absorbed)} of 15 nutrients` : MICROBES.find((m) => m.id === id)!.how; }
  note(k: 'absorbed' | 'divided' | 'cleared') { this.d[k]++; this.late++; this.earned(); if (this.late > 5) this.save(); }
  colony(n: number) { if (n > this.d.best) { this.d.best = n; this.late++; } }
  /** A quest is done inside this animal. @returns true the first time in this one. */ finish(host: string) { const first = !this.d.hosts.includes(host); if (first) this.d.hosts.push(host); this.d.quests++; this.save(); this.earned(); return first; }
  /** @returns true the first time it is met. */ fact(f: FactId) { if (this.d.facts.includes(f)) return false; this.d.facts.push(f); this.late++; return true; }
}
