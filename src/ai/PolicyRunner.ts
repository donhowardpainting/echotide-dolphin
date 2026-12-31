import type { InferenceSession } from 'onnxruntime-web/wasm';
import { ACTION_DIM, ALL_SCENARIOS, OBS_DIM, POLICY_VERSION, SCENARIOS, type PolicyManifest, type ScenarioName } from './types';

type Ort = typeof import('onnxruntime-web/wasm');
/** Longest to wait for the runtime to arrive and compile, and for each policy file, ms. */ const RUNTIME_MS = 60_000, POLICY_MS = 20_000;

function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`${what} timed out`)), ms); })]).finally(() => clearTimeout(t));
}
async function fetchWithin(url: string, what: string) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), POLICY_MS);
  try {
    const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(`${what} failed to load (HTTP ${r.status})`);
    /* a host that answers every path with the page itself */ if ((r.headers.get('content-type') ?? '').includes('text/html')) throw new Error(`${what} is missing`);
    return new Uint8Array(await r.arrayBuffer());
  } catch (e) { throw c.signal.aborted ? new Error(`${what} timed out`) : e; } finally { clearTimeout(t); }
}

/** The policies and the runtime they need. Nothing is fetched, not even the runtime's own code, until `load`, and the five newer policies not until `loadOne`. */
export class PolicyRunner {
  manifest: PolicyManifest | null = null; private ort: Ort | null = null; private readonly sessions = new Map<ScenarioName, InferenceSession>(); private loading: Promise<void> | null = null; private line: Promise<unknown> = Promise.resolve(); /** How long the last `run` took, not counting any wait for its turn. */ ms = 0;
  get loaded(): ScenarioName[] { return ALL_SCENARIOS.filter((s) => this.sessions.has(s)); }

  /** Fetch and compile whatever is not here yet. A failure is not remembered, so it can be tried again. */
  load(): Promise<void> { return (this.loading ??= this.fetchAll().finally(() => { this.loading = null; })); }

  /** One of the newer policies. The runtime has to be here already. */
  async loadOne(name: ScenarioName) {
    if (this.sessions.has(name)) return; const file = await fetchWithin(`${import.meta.env.BASE_URL}ai/policies/${name}.onnx`, `Policy ${name}`); if (!this.ort) throw new Error('ONNX runtime is not loaded'); if (!this.sessions.has(name)) await this.create(this.ort, name, file);
  }
  /** The runtime has one stack for everybody: two calls that overlap would write over each other's. */
  private turn<T>(f: () => Promise<T>): Promise<T> { const p = this.line.then(f); this.line = p.catch(() => {}); return p; }
  private create(ort: Ort, name: ScenarioName, file: Uint8Array) {
    return this.turn(async () => { if (this.sessions.has(name)) return; const s = await within(ort.InferenceSession.create(file, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }), RUNTIME_MS, `Policy ${name}`); try { await this.check(ort, name, s); } catch (e) { void s.release(); throw e; } this.sessions.set(name, s); });
  }

  private async fetchAll() {
    if (SCENARIOS.every((s) => this.sessions.has(s))) return; const base = `${import.meta.env.BASE_URL}ai/policies/`;
    this.manifest = await this.readManifest(`${base}manifest.json`);
    /* the policies are tiny and the runtime is not: find out that a policy is missing before asking for 15 MB */
    const files = await Promise.all(SCENARIOS.map((s) => fetchWithin(`${base}${s}.onnx`, `Policy ${s}`)));
    const ort = (this.ort ??= await within(this.runtime(), RUNTIME_MS, 'ONNX runtime'));
    for (let i = 0; i < SCENARIOS.length; i++) if (!this.sessions.has(SCENARIOS[i])) await this.create(ort, SCENARIOS[i], files[i]);
  }
  /** The CPU build only, on this thread: it needs no worker and no cross-origin isolation, and the WASM is an asset of our own, never a CDN's. */
  private async runtime(): Promise<Ort> {
    const [ort, wasm] = await Promise.all([import('onnxruntime-web/wasm'), import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url')]);
    ort.env.logLevel = 'error'; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = { wasm: new URL(wasm.default, location.href).href }; return ort;
  }
  /** Optional: without it the policies still say for themselves what shape they are. If it is there it has to agree. */
  private async readManifest(url: string): Promise<PolicyManifest | null> {
    let m: PolicyManifest; try { m = JSON.parse(new TextDecoder().decode(await fetchWithin(url, 'Manifest'))) as PolicyManifest; } catch { return null; }
    if (m.version !== POLICY_VERSION || m.obsDim !== OBS_DIM || m.actionDim !== ACTION_DIM) throw new Error(`Policies are for ${m.version}, ${m.obsDim} in and ${m.actionDim} out`); return m;
  }
  /** Two blank agents through it: proves the contract, and gets the slow first run over with before anybody is timing. */
  private async check(ort: Ort, name: ScenarioName, s: InferenceSession) {
    if (!s.inputNames.includes('obs') || !s.outputNames.includes('action')) throw new Error(`Policy ${name} has the wrong inputs or outputs`);
    for (let i = 0; i < 3; i++) await this.infer(ort, name, s, new Float32Array(2 * OBS_DIM), 2);
  }
  private async infer(ort: Ort, name: ScenarioName, s: InferenceSession, obs: Float32Array, n: number) {
    const out = (await s.run({ obs: new ort.Tensor('float32', obs, [n, OBS_DIM]) })).action, d = out.data; if (!(d instanceof Float32Array) || d.length !== n * ACTION_DIM) throw new Error(`Policy ${name} gave the wrong shape`);
    for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) throw new Error(`Policy ${name} gave a number that is not one`); return d;
  }
  /** `n` agents, one call. @returns n × 4 actions. */
  run(name: ScenarioName, obs: Float32Array, n: number): Promise<Float32Array> { const s = this.sessions.get(name); const ort = this.ort; return ort && s ? this.turn(async () => { const t = performance.now(), out = await this.infer(ort, name, s, obs, n); this.ms = performance.now() - t; return out; }) : Promise.reject(new Error(`Policy ${name} is not loaded`)); }
}
