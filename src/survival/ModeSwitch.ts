import './survival.css';
import { settings } from '../core/Settings';
import { DIFFICULTIES, MODES, TUNING, type Difficulty, type GameMode } from './Difficulty';
import { HEART, WAVE } from './icons';

const SAY: Record<GameMode, [name: string, blurb: string]> = { explore: ['Explore', 'Relaxed. Nothing hunts you'], survival: ['Survival', 'Eat, hide and escape. One life'] };

/** Explore or Survival, and how hard: the same control in the menu and in the settings, so that it is learned once. */
export class ModeSwitch {
  readonly el = document.createElement('div'); onGesture = () => {};
  constructor() {
    const e = this.el; e.className = 'mode-box'; e.innerHTML = `<div class="mode-pick" role="group" aria-label="Game mode">${MODES.map((m) => `<button data-mode="${m}">${m === 'explore' ? WAVE : HEART}<span><b>${SAY[m][0]}</b><small>${SAY[m][1]}</small></span></button>`).join('')}</div><div class="mode-hard"><div class="set-seg" role="group" aria-label="Survival difficulty">${DIFFICULTIES.map((d) => `<button data-difficulty="${d}">${TUNING[d].name}</button>`).join('')}</div><small></small></div>`;
    e.addEventListener('click', (v) => { const b = (v.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; this.onGesture(); if (b.dataset.mode) settings.set({ gameMode: b.dataset.mode as GameMode }); else if (b.dataset.difficulty) settings.set({ difficulty: b.dataset.difficulty as Difficulty }); }); settings.onChange(() => this.sync()); this.sync();
  }
  private sync() {
    const e = this.el, m = settings.gameMode, d = settings.difficulty; e.dataset.mode = m; for (const b of e.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.mode ? b.dataset.mode === m : b.dataset.difficulty === d));
    e.querySelector('.mode-hard > small')!.textContent = m === 'survival' ? TUNING[d].blurb : 'For Survival';
  }
}
