import type { EraWorldId, FormId } from '../core/forms';
import { isEraWorld } from '../core/forms';
import { EraWorld, type EraHooks } from '../eras/EraWorld';
import type { Feel } from '../core/Haptics';
import type { Beast } from '../eras/Beast';
import type { Game } from './Game';

/** What F is called for each body in the eras; a bat's teeth are its ears, so it has none. */
export const ERA_STRIKE: Partial<Record<FormId, string>> = { lion: 'Pounce', trex: 'Bite', velociraptor: 'Leap', pteranodon: 'Snatch', mosasaurus: 'Bite', custom: 'Strike' };

/** What a sound made by your own body feels like. */
const FEEL: Partial<Record<string, Feel>> = { sonar: 'sonar', roar: 'song', pack: 'pulse', bite: 'strike', eat: 'eat', dash: 'dash', swoop: 'dash', growl: 'hit', splash: 'splash', thud: 'thud' };

/** Builds the other eras when somebody first needs them, and passes on what happens there. */
export class Eras {
  private readonly built: Partial<Record<EraWorldId, EraWorld>> = {}; readonly visited = new Set<EraWorldId>(); private idle = 0;
  constructor(private readonly g: Game, private readonly q: { detail: number; shadow: number }) {}
  get here(): EraWorld | null { const w = this.g.dir.world; return isEraWorld(w) ? this.world(w) : null; }
  get all() { return Object.values(this.built); }
  world(w: EraWorldId): EraWorld { return (this.built[w] ??= this.tell(w, new EraWorld(this.g.r, w, this.g.seed, this.q, this.hooks(w)))); }
  /** The one that is built, or nothing: never causes a build. */
  peek(w: EraWorldId) { return this.built[w] ?? null; }
  /** Someone is looking at the travel sheet or the Lab: build and compile the eras between frames so the journey itself is smooth. */
  expect() { if (this.idle || this.g.review) return; const next = () => { const w = (['savanna', 'cretaceous'] as const).find((k) => !this.built[k]); if (!w) return; this.g.compile(w); this.idle = window.setTimeout(next, 260); }; this.idle = window.setTimeout(next, 420); }
  reset() { for (const e of this.all) { e.dismiss(); e.reset(); } }
  /** What happens there goes into the same story as everything else. */
  private tell(w: EraWorldId, e: EraWorld) {
    const g = this.g, on = () => g.dir.world === w && !g.staging; e.eco.onSay = (v) => { if (on()) g.chronicle.event(v); }; e.eco.onHunt = () => { if (on()) g.chronicle.hunt(); };
    e.eco.onAte = (n) => { if (on()) { g.chronicle.ate(n); g.hud.feed.fed(); g.survival.ate(1, n); g.progress.note('eat', n); g.audio.crunch(1); } }; queueMicrotask(() => { g.sandbox?.land(); g.progress.arm(); }); return e;
  }
  private hooks(w: EraWorldId): EraHooks {
    const g = this.g, on = () => g.dir.world === w && !g.staging, A = g.audio; return {
      sound: (k, b: Beast, near) => { if (!on()) return; A.era(k, b.species, b.size, near); const f = b.player && near > 0.3 ? FEEL[k] : undefined; if (f) g.feel(f, k === 'roar' && b.size > 6 ? 1.6 : 1); }, shake: (k) => { if (g.dir.world === w) { const c = this.world(w).chase; c.shake = Math.max(c.shake, k); } },
      toast: (t, s) => { if (on()) g.hud.toast(t, s); }, deed: (d, b) => { if (g.dir.world === w && b.player && b.form) g.deed(d, b.form); }, score: (n) => { if (g.dir.world === w) g.journal.add(n); }, hurt: (c) => { if (on()) { g.hud.feed.hurt(c); g.survival.struck(w === 'savanna' ? 'hyena' : 'trex', c); g.feel('hurt', 0.7 + c); } },
      cue: (k, much) => { if (on()) { A.cue(k, much); if (k === 'pounce') g.feel('strike'); else if (k === 'plunge') g.feel('splash'); } }, savour: (sec) => { if (on()) g.sandbox.savour(sec); },
    };
  }
}
