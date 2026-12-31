/** The shared policy contract, echotide-ai-v1. The Python trainer writes files to it; everything in `src/ai` reads them by it. */
export const POLICY_VERSION = 'echotide-ai-v1';
export const OBS_DIM = 32;
export const ACTION_DIM = 4;
/** Metres that count as 1 in every relative position. */ export const OBS_RANGE = 60;

/** The first three load together, when the learned AI is switched on. */
export type CoreScenario = 'orca_pod' | 'predator_prey' | 'fish_schooling';
/** The five newer ones load one at a time, when an animal that needs one is about, and fail one at a time too. */
export type NextScenario = 'raptor_dive' | 'raptor_pack' | 'shark_hunt' | 'sea_lion_hunt' | 'reef_stealth';
export type ScenarioName = CoreScenario | NextScenario;
export const SCENARIOS: readonly CoreScenario[] = ['orca_pod', 'predator_prey', 'fish_schooling'];
export const NEXT_SCENARIOS: readonly NextScenario[] = ['raptor_dive', 'raptor_pack', 'shark_hunt', 'sea_lion_hunt', 'reef_stealth'];
export const ALL_SCENARIOS: readonly ScenarioName[] = [...SCENARIOS, ...NEXT_SCENARIOS];

export interface Vec3Like { x: number; y: number; z: number }
/** Somebody swimming nearby: where, and how it is moving. */
export interface AIAlly extends Vec3Like { vx: number; vy: number; vz: number }

/** One animal as a policy is told about it, in world space. Callers keep one of these and write over it, so nothing is allocated per agent. */
export interface AIAgentInput {
  /** `y` is metres above the still surface; below it is negative. */ x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  /** The game's heading: 0 faces -z, and left is positive. */ yaw: number;
  maxSpeed: number;
  /** 0..1. */ stamina: number; skill: number;
  /** -1 prey or schooler, 0 support, 1 hunter. */ role: number;
  target: Vec3Like | null; threat: Vec3Like | null;
  ally1: AIAlly | null; ally2: AIAlly | null;
  /** Middle of its companions; null when it is alone. */ centroid: Vec3Like | null;
  /** Two numbers about itself, 0..1, that some policies are told in place of the centroid. */ own?: readonly [number, number] | null;
  /** Clear water ahead, left, right, up, down and behind; 1 is clear. */ readonly rays: Float32Array;
}

/** What a policy asks for. Every number is in -1..1. */
export interface AISteerOutput {
  /** Share of the fastest turn; positive is to the animal's left, as yaw is everywhere in the game. */ turn: number;
  /** Share of the fastest pitch rate; positive is nose up. */ pitch: number;
  /** -1 is a quarter of top speed, 1 is all of it. */ throttle: number;
  /** Above 0.5: lunge, flank, dive or scatter. */ special: number;
}

/** Not asked for yet, on its way, steering, or out of action until the learned AI is next switched on. */
export type NextState = 'idle' | 'loading' | 'ready' | 'failed';
export type LearnedAIState = 'off' | 'loading' | 'active' | 'fallback';
export interface LearnedAIStatus {
  enabled: boolean; state: LearnedAIState; fallbackReason: string | null; loadedPolicies: ScenarioName[]; /** From the manifest: cpu-smoke or colab-gpu. */ trainedOn: string | null;
  /** One tick's inference over every scenario, and the mean of the last ten ticks. */ lastInferenceMs: number; avgInferenceMs: number;
  /** Agents in the last tick, in all and by scenario. */ batchedAgentCount: number; batches: Record<ScenarioName, number>;
  /** Ticks so far, and `session.run` calls so far by scenario. */ ticks: number; runs: Record<ScenarioName, number>;
  /** The rate asked for. */ tickHz: number; skill: number;
  /** How each of the newer policies is getting on by itself. */ next: Record<NextScenario, { state: NextState; reason: string | null }>;
}

export interface PolicyManifest { version: string; obsDim: number; actionDim: number; trainedOn?: string; updatedAt?: string; policies?: Partial<Record<ScenarioName, unknown>> }
