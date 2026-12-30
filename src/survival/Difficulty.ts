export type GameMode = 'explore' | 'survival';
export type Difficulty = 'chill' | 'normal' | 'apex';
export const MODES: readonly GameMode[] = ['explore', 'survival'];
export const DIFFICULTIES: readonly Difficulty[] = ['chill', 'normal', 'apex'];
export const isMode = (v: unknown): v is GameMode => MODES.includes(v as GameMode);
export const isDifficulty = (v: unknown): v is Difficulty => DIFFICULTIES.includes(v as Difficulty);

export interface Tuning {
  name: string; blurb: string;
  /** Times the odds of every strike, and what one costs. */ odds: number; damage: number;
  /** Times the speed at which hunger grows. */ drain: number;
  /** Seconds of warning before a lunge, and between one attack and the next. */ windup: number; calm: number;
  /** Seconds between predators coming to look, at the least and the most. */ prowl: readonly [number, number];
}
export const TUNING: Record<Difficulty, Tuning> = {
  chill: { name: 'Chill', blurb: 'Half the odds, half the damage', odds: 0.5, damage: 0.5, drain: 0.6, windup: 1.5, calm: 9, prowl: [26, 44] },
  normal: { name: 'Normal', blurb: 'A fair fight for your life', odds: 1, damage: 1, drain: 1, windup: 1.1, calm: 6, prowl: [15, 28] },
  apex: { name: 'Apex', blurb: 'Sharper predators, faster hunger', odds: 1.25, damage: 1.35, drain: 1.3, windup: 0.8, calm: 3.5, prowl: [9, 18] },
};
