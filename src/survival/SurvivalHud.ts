import './survival.css';
import { settings } from '../core/Settings';
import { TUNING } from './Difficulty';
import { ARROW, BOLT, FOOD, HEART, WAVE } from './icons';
import type { PredatorState } from './Predation';
import type { VitalSigns } from './Vitals';

const METERS = [['health', 'Health', HEART], ['hunger', 'Energy', FOOD], ['stamina', 'Stamina', BOLT]] as const;
const WORD: Record<PredatorState, string> = { unnoticed: 'Unnoticed', curious: 'Noticed you', stalking: 'Stalking you', striking: 'About to strike' };
export interface ThreatView { name: string; chance: number; state: PredatorState; tip: string; distance: number; /** Where it is: clockwise from dead ahead on the screen, radians. */ bearing: number; incoming: boolean }
export interface SurvivalView { /** Somewhere the meters have a place at all. */ shown: boolean; vitals: VitalSigns; winded: boolean; grace: number; eating: string; time: number; threat: ThreatView | null }
export const clock = (sec: number) => { const s = Math.floor(sec), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`; };

/** Three meters, a line about whoever is thinking of eating you, and in Explore only a small pill to say that nobody is. */
export class SurvivalHud {
  readonly el = document.createElement('section'); readonly badge = document.createElement('div'); readonly pill = document.createElement('button'); onMode = () => {}; private readonly last: Record<string, string> = {}; private flash = 0;
  constructor(private readonly root: HTMLElement) {
    const e = this.el, b = this.badge, p = this.pill; e.className = 'sv'; e.id = 'survival-hud'; e.setAttribute('aria-label', 'Survival'); e.innerHTML = `<header><button class="sv-mode" id="survival-pill" aria-label="Survival. Change mode">${HEART}<span data-v="mode"></span></button><em data-v="note"></em></header><div class="sv-row">${METERS.map(([id, t, icon]) => `<div class="sv-m" data-m="${id}" role="meter" aria-label="${t}" aria-valuemin="0" aria-valuemax="100">${icon}<span>${t}</span><i><u></u></i><b></b></div>`).join('')}</div>`;
    b.className = 'sv-threat'; b.id = 'threat-badge'; b.setAttribute('role', 'status'); b.innerHTML = `<i class="svt-way">${ARROW}</i><p><b data-v="who"></b><span data-v="odds"></span></p><p class="svt-sub"><em data-v="state"></em><span data-v="tip"></span></p><u class="svt-bar"><s></s></u>`;
    p.className = 'mode-pill'; p.id = 'mode-pill'; p.innerHTML = `${WAVE}<span>Explore</span>`; p.setAttribute('aria-label', 'Explore mode. Change mode'); p.title = 'Explore or Survival'; for (const k of [p, e.querySelector<HTMLElement>('.sv-mode')!]) k.addEventListener('click', () => { k.blur(); this.onMode(); });
    root.append(e, b); root.querySelector('.crest')!.append(p);
  }
  private text(s: HTMLElement, k: string, v: string) { if (this.last[k] === v) return; this.last[k] = v; s.querySelector(`[data-v=${k}]`)!.textContent = v; }
  hit() { this.el.classList.add('hit'); clearTimeout(this.flash); this.flash = window.setTimeout(() => this.el.classList.remove('hit'), 420); }
  frame(o: SurvivalView) {
    const c = this.root.classList, T = o.shown ? o.threat : null; c.toggle('surviving', o.shown); c.toggle('threatened', !!T); if (!o.shown) return;
    this.text(this.el, 'mode', `Survival · ${TUNING[settings.difficulty].name}`); this.text(this.el, 'note', o.grace > 0 ? `Safe ${Math.ceil(o.grace)}s` : o.eating || clock(o.time)); this.el.classList.toggle('safe', o.grace > 0);
    for (const [id] of METERS) { const v = o.vitals[id], n = String(Math.ceil(v)), key = `${n}${id === 'stamina' && o.winded}`; if (this.last[id] === key) continue; this.last[id] = key; const m = this.el.querySelector<HTMLElement>(`[data-m=${id}]`)!; m.style.setProperty('--k', (v / 100).toFixed(3)); m.setAttribute('aria-valuenow', n); m.querySelector('b')!.textContent = n; m.classList.toggle('low', id === 'stamina' ? o.winded : v <= 25); }
    if (!T) return; const b = this.badge; b.dataset.state = T.state; this.text(b, 'who', T.name); this.text(b, 'odds', `${T.chance}% strike chance`); this.text(b, 'state', T.incoming ? 'Striking now' : WORD[T.state]); this.text(b, 'tip', T.tip); b.style.setProperty('--k', (T.chance / 100).toFixed(2)); b.style.setProperty('--way', `${T.bearing.toFixed(2)}rad`);
  }
}
