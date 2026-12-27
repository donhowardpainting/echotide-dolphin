import './wild.css';
import { clamp } from '../core/math';
import type { WildEvent } from '../creatures/Ecosystem';

/** What the animals around you are up to, one line at a time, and what it costs you when it is you they are angry with. */
export class WildFeed {
  private readonly line: HTMLElement; private readonly text: HTMLElement; private readonly vital: HTMLElement; private readonly red: HTMLElement; private shown = ''; private pain = 0; private last = '';
  constructor(root: HTMLElement) {
    const f = document.createElement('div'); f.className = 'feed'; f.innerHTML = '<p class="wild" id="wildlife-event" role="status"><i></i><span></span></p><p class="vital" id="stamina" role="meter" aria-label="Stamina" aria-valuemin="0" aria-valuemax="100"><span>Stamina</span><i><u></u></i></p>';
    this.red = document.createElement('div'); this.red.className = 'hurt'; root.prepend(this.red); root.append(f); this.line = f.querySelector('.wild')!; this.text = this.line.querySelector('span')!; this.vital = f.querySelector('.vital')!;
  }
  /** A blow landed on the player. */
  hurt(cost: number) { this.pain = Math.min(1, this.pain + 0.45 + cost); this.vital.classList.remove('hit'); void this.vital.offsetWidth; this.vital.classList.add('hit'); }
  frame(e: WildEvent | null, vigor: number | null, dt: number) {
    const key = e ? e.kind + e.text : ''; if (key !== this.shown) { this.shown = key; this.line.classList.toggle('on', !!e); if (e) { this.text.textContent = e.text; this.line.dataset.kind = e.kind; this.line.classList.remove('in'); void this.line.offsetWidth; this.line.classList.add('in'); } }
    const v = vigor ?? 1; this.vital.classList.toggle('on', v < 0.985); this.vital.classList.toggle('low', v < 0.4); this.vital.style.setProperty('--v', v.toFixed(3)); this.vital.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    this.pain *= Math.exp(-2.1 * dt); const o = clamp(this.pain + (vigor === null ? 0 : (0.5 - v) * 0.5), 0, 1).toFixed(2); if (o !== this.last) { this.last = o; this.red.style.opacity = o; }
  }
}
