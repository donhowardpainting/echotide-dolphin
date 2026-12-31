import { buildObservation } from './ObservationBuilder';
import { PolicyRunner } from './PolicyRunner';
import { ACTION_DIM, ALL_SCENARIOS, NEXT_SCENARIOS, OBS_DIM, SCENARIOS, type AIAgentInput, type AISteerOutput, type LearnedAIState, type LearnedAIStatus, type NextScenario, type NextState, type ScenarioName } from './types';

/** Decisions a second, and the seconds between them. */ export const TICK_HZ = 15; const TICK = 1 / TICK_HZ;
/** Mean milliseconds a tick may take, over how many ticks, before the scripted AI has the sea back. */ export const BUDGET_MS = 12, BUDGET_TICKS = 10;
/** Most agents in one batch, and the highest key an agent may have. */ export const MAX_BATCH = 128, MAX_KEY = 512;
/** Most animals each newer policy may have in a batch, and the mean milliseconds one may take before it alone is let go. */ export const NEXT_BATCH: Record<NextScenario, number> = { raptor_dive: 4, raptor_pack: 6, shark_hunt: 3, sea_lion_hunt: 4, reef_stealth: 10 }, NEXT_BUDGET_MS = 6;
/** How fast steering eases to the newest decision, and how fast an animal is taken up and let go, per second. */ const EASE = 14, TAKE = 4;
/** Seconds a decision stays good for. */ const STALE = 0.5;
const SAVED = 'echotide.learnedAI';

export interface SkillContext { mode: 'explore' | 'survival'; difficulty: string; /** 1..100, once creatures have levels. */ level?: number | null }
const SKILL: Record<string, number> = { chill: 0.3, easy: 0.3, normal: 0.62, hard: 0.95, apex: 0.95 }, EXPLORE = 0.55;
/** How sharp the animals are, 0..1: the difficulty decides, and a level moves it up to 0.2 either way. */
export function skillFor({ mode, difficulty, level }: SkillContext) {
  const base = mode === 'survival' ? SKILL[difficulty] ?? SKILL.normal : EXPLORE; if (level == null || !Number.isFinite(level)) return base;
  const t = (Math.min(100, Math.max(1, level)) - 1) / 99; return Math.min(1, Math.max(0, base + (t - 0.5) * 0.4));
}

/** One scenario: this tick's batch, and what every agent in it is doing and has been told to do. */
class Lane {
  readonly obs: Float32Array; readonly keys: Int16Array; n = 0; last = 0; runs = 0; /** Anybody in hand? */ private awake = false;
  constructor(readonly most = MAX_BATCH) { this.obs = new Float32Array(most * OBS_DIM); this.keys = new Int16Array(most); }
  readonly now = new Float32Array(MAX_KEY * ACTION_DIM); readonly goal = new Float32Array(MAX_KEY * ACTION_DIM); /** 0..1, how far each is in the policy's hands. */ readonly hold = new Float32Array(MAX_KEY); /** Seconds since each was last decided for. */ readonly age = new Float32Array(MAX_KEY).fill(99);
  clear() { this.n = this.last = 0; this.awake = false; this.hold.fill(0); this.age.fill(99); }
  /** Decisions have come back for the first `n` keys. */
  take(out: Float32Array, n: number) {
    for (let i = 0; i < n; i++) { const k = this.keys[i], o = k * ACTION_DIM, fresh = this.hold[k] <= 0; this.age[k] = 0; for (let j = 0; j < ACTION_DIM; j++) { const v = Math.max(-1, Math.min(1, out[i * ACTION_DIM + j])); this.goal[o + j] = v; if (fresh) this.now[o + j] = v; } }
    this.last = n; this.awake ||= n > 0;
  }
  ease(dt: number) {
    if (!this.awake) return; let any = false; const e = 1 - Math.exp(-EASE * dt), H = this.hold; for (let k = 0; k < MAX_KEY; k++) { const live = (this.age[k] += dt) < STALE; if (!live && H[k] <= 0) continue; any = true; H[k] = live ? Math.min(1, H[k] + TAKE * dt) : Math.max(0, H[k] - TAKE * dt); for (let o = k * ACTION_DIM, j = 0; j < ACTION_DIM; j++) this.now[o + j] += (this.goal[o + j] - this.now[o + j]) * e; } this.awake = any;
  }
}

/**
 * Whether the learned AI is on, and everything between the game and the policies: the switch, the clock, the batches, the smoothing, and the
 * way out. It knows nothing about the sea; `LearnedCreatures` tells it who is swimming and does what it says. While it is off it costs nothing.
 */
export class LearnedAIController {
  private on = false; private state: LearnedAIState = 'off'; private reason: string | null = null; private readonly runner = new PolicyRunner(); private readonly heard: (() => void)[] = [];
  private readonly lanes = Object.fromEntries(ALL_SCENARIOS.map((s) => [s, new Lane(s in NEXT_BATCH ? NEXT_BATCH[s as NextScenario] : MAX_BATCH)])) as Record<ScenarioName, Lane>;
  /** The newer policies, each on its own: how it is, why not, and what its last few runs cost. */ private readonly next = Object.fromEntries(NEXT_SCENARIOS.map((s) => [s, { state: 'idle', reason: null, mean: 0, timed: 0 }])) as unknown as Record<NextScenario, { state: NextState; reason: string | null; mean: number; timed: number }>;
  private wait = 0; private busy = false; /** Goes up at every change of heart, so that an answer to an old question is ignored. */ private turn = 0; private ticks = 0; private readonly spent = new Float64Array(BUDGET_TICKS); private timed = 0; private lastMs = 0;
  /** Set by the game. */ context: SkillContext = { mode: 'explore', difficulty: 'normal' };
  /** For tests: what to pretend. */ private readonly pretend = { broken: '', slow: 0, next: new Set<NextScenario>() };

  constructor() { try { this.on = localStorage.getItem(SAVED) === 'true'; } catch { /* private mode, or no browser */ } if (this.on) this.state = 'loading'; }

  get enabled() { return this.on; } get active() { return this.state === 'active'; } get skill() { return skillFor(this.context); }
  get status(): LearnedAIStatus {
    const L = this.lanes, each = (f: (l: Lane) => number) => Object.fromEntries(ALL_SCENARIOS.map((s) => [s, f(L[s])])) as Record<ScenarioName, number>, batches = each((l) => l.last);
    return { enabled: this.on, state: this.state, fallbackReason: this.reason, loadedPolicies: this.runner.loaded, trainedOn: this.runner.manifest?.trainedOn ?? null, lastInferenceMs: this.lastMs, avgInferenceMs: this.mean, batchedAgentCount: ALL_SCENARIOS.reduce((n, s) => n + batches[s], 0), batches, ticks: this.ticks, runs: each((l) => l.runs), tickHz: TICK_HZ, skill: this.skill, next: Object.fromEntries(NEXT_SCENARIOS.map((s) => [s, { state: this.next[s].state, reason: this.next[s].reason }])) as LearnedAIStatus['next'] };
  }
  onChange(f: () => void) { this.heard.push(f); }

  // ------------------------------------------------------------ the switch
  setEnabled(on: boolean) {
    if (on === this.on) return; this.on = on; try { localStorage.setItem(SAVED, String(on)); } catch { /* private mode */ }
    if (on) void this.start(); else { this.turn++; this.reset(); this.become('off'); }
  }
  /** Load, if it is wanted and has not been. The game calls this once it is up, for whoever left it on. */
  async start() {
    if (!this.on || this.state === 'active') return; const mine = ++this.turn; this.reset(); this.become('loading');
    try { if (this.pretend.broken) throw new Error(this.pretend.broken); await this.runner.load(); if (mine === this.turn) this.become('active'); } catch (e) { if (mine === this.turn) this.fail(e); }
  }
  /** Something is wrong with it: the scripted AI carries on, and the switch stays where the player left it. */
  fail(e: unknown) { if (!this.on) return; this.turn++; this.reset(); this.become('fallback', (e instanceof Error ? e.message : String(e)).slice(0, 140) || 'Unknown error'); }
  private become(s: LearnedAIState, why: string | null = null) { this.state = s; this.reason = why; for (const f of this.heard) f(); }
  private reset() { this.wait = 0; this.busy = false; this.ticks = this.timed = this.lastMs = 0; for (const s of ALL_SCENARIOS) { this.lanes[s].clear(); this.lanes[s].runs = 0; } for (const s of NEXT_SCENARIOS) Object.assign(this.next[s], { state: 'idle', reason: null, mean: 0, timed: 0 }); }

  // ------------------------------------------------------------ the newer policies, one at a time
  /** Somebody here could use this one: fetch it, the first time. @returns whether it is ready. Until it is, and if it never is, the scripts do its work. */
  want(s: NextScenario) {
    const x = this.next[s]; if (this.state !== 'active' || x.state !== 'idle') return this.state === 'active' && x.state === 'ready'; x.state = 'loading'; const mine = this.turn;
    (this.pretend.next.has(s) ? Promise.reject(new Error(`Simulated failure of ${s}`)) : this.runner.loadOne(s)).then(() => { if (mine === this.turn) x.state = 'ready'; }, (e) => { if (mine === this.turn) this.drop(s, e); }); return false;
  }
  ready(s: NextScenario) { return this.state === 'active' && this.next[s].state === 'ready'; }
  /** This one is no use; the others carry on. */
  drop(s: NextScenario, e: unknown) { const x = this.next[s]; x.state = 'failed'; x.reason = (e instanceof Error ? e.message : String(e)).slice(0, 140) || 'Unknown error'; this.lanes[s].clear(); }

  // ------------------------------------------------------------ the clock
  /** Every step of the game. When a decision is due, `gather` is asked to `observe` everybody. */
  step(dt: number, gather: () => void) {
    if (this.state !== 'active') return; for (const s of ALL_SCENARIOS) this.lanes[s].ease(dt); this.wait -= dt; if (this.wait > 0 || this.busy) return;
    this.wait = Math.max(0, this.wait + TICK); for (const s of ALL_SCENARIOS) this.lanes[s].n = 0; gather(); void this.think();
  }
  /** Put one animal in this tick's batch. @returns false if there is no room for it. */
  observe(s: ScenarioName, key: number, a: AIAgentInput) { const L = this.lanes[s]; if (L.n >= L.most || key < 0 || key >= MAX_KEY) return false; buildObservation(L.obs, L.n * OBS_DIM, a); L.keys[L.n++] = key; return true; }
  /** What it should be doing at this moment, smoothed. @returns 0..1, how much of a say the policy has: 0 for an animal it is not steering. */
  steer(s: ScenarioName, key: number, out: AISteerOutput) {
    if (this.state !== 'active' || key < 0 || key >= MAX_KEY) return 0; const L = this.lanes[s], o = key * ACTION_DIM, A = L.now; out.turn = A[o]; out.pitch = A[o + 1]; out.throttle = A[o + 2]; out.special = A[o + 3]; return L.hold[key];
  }

  /** One `session.run` for each scenario with anybody in it. The batches are not written to again until it is done. */
  private async think() {
    const mine = this.turn; this.busy = true; let ms = 0;
    try {
      for (const s of SCENARIOS) { const L = this.lanes[s], n = L.n; if (!n) { L.last = 0; continue; } const out = await this.runner.run(s, L.obs.subarray(0, n * OBS_DIM), n); ms += this.runner.ms; if (mine !== this.turn) return; L.runs++; L.take(out, n); }
      for (const s of NEXT_SCENARIOS) {
        const L = this.lanes[s], n = L.n, x = this.next[s]; if (!n || x.state !== 'ready') { L.last = 0; continue; }
        try { const out = await this.runner.run(s, L.obs.subarray(0, n * OBS_DIM), n); if (mine !== this.turn) return; L.runs++; L.take(out, n); x.mean += (this.runner.ms - x.mean) / Math.min(++x.timed, BUDGET_TICKS); if (x.timed >= BUDGET_TICKS && x.mean > NEXT_BUDGET_MS) throw new Error(`Inference too slow (${x.mean.toFixed(1)} ms, budget ${NEXT_BUDGET_MS} ms)`); } catch (e) { if (mine !== this.turn) return; this.drop(s, e); }
      }
      this.busy = false; this.clocked(ms + this.pretend.slow);
    } catch (e) { if (mine === this.turn) this.fail(e); }
  }
  private get mean() { const n = Math.min(this.timed, BUDGET_TICKS); let t = 0; for (let i = 0; i < n; i++) t += this.spent[i]; return n ? t / n : 0; }
  private clocked(ms: number) { this.ticks++; this.lastMs = ms; this.spent[this.timed++ % BUDGET_TICKS] = ms; if (this.timed >= BUDGET_TICKS && this.mean > BUDGET_MS) this.fail(`Inference too slow (${this.mean.toFixed(1)} ms, budget ${BUDGET_MS} ms)`); }

  // ------------------------------------------------------------ for tests
  /** `window.__echotideAI`: look at it, and make it fail on purpose. */
  readonly debug = {
    status: () => this.status, setEnabled: (on: boolean) => this.setEnabled(on),
    /** Fail to load, now if it is on and otherwise the next time it is asked. */ simulateLoadFailure: (why = 'Simulated load failure') => { this.pretend.broken = why; if (this.on) { this.setEnabled(false); this.setEnabled(true); } },
    /** Add this many milliseconds to every tick's time. */ simulateSlowInference: (ms = BUDGET_MS * 3) => { this.pretend.slow = ms; }, /** Break one of the newer policies: now if it is running, and otherwise when it is next asked for. */ simulatePolicyFailure: (s: NextScenario) => { this.pretend.next.add(s); if (this.next[s].state === 'ready') this.drop(s, new Error(`Simulated failure of ${s}`)); },
    clearSimulations: () => { this.pretend.next.clear(); this.pretend.broken = ''; this.pretend.slow = 0; },
    /** Everybody being steered in a scenario: what it was last told, what it is doing on the way there, and how far it is in hand. */
    agents: (s: ScenarioName) => { const L = this.lanes[s], at = (a: Float32Array, k: number) => Array.from(a.subarray(k * ACTION_DIM, (k + 1) * ACTION_DIM)), out: { key: number; hold: number; goal: number[]; now: number[] }[] = []; for (let k = 0; k < MAX_KEY; k++) if (L.hold[k] > 0) out.push({ key: k, hold: L.hold[k], goal: at(L.goal, k), now: at(L.now, k) }); return out; },
    /** The last batch exactly as the policy saw it, one row an agent. */ observations: (s: ScenarioName) => { const L = this.lanes[s]; return Array.from({ length: L.last }, (_, i) => Array.from(L.obs.subarray(i * OBS_DIM, (i + 1) * OBS_DIM))); },
    skillFor,
  };
}

/** The one there is. The settings switch it; the game steps it. */
export const learnedAI = new LearnedAIController();
declare global { interface Window { __echotideAI?: LearnedAIController['debug'] } }
if (typeof window !== 'undefined') window.__echotideAI = learnedAI.debug;
