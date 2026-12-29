import type { Activity } from '../core/activities';
import { svg } from './glyphs';

const TICK = svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>'), FLAG = svg('<path d="M6 21V4M6 5c4-2.500 7 2.500 12 0v8c-5 2.500-8-2.500-12 0"/>');
/** What this animal could be doing: one line under your name, and a hairline of how far along it is. On a phone it is only the name and the count. */
export class ActivityPill {
  readonly el = document.createElement('button'); onGesture = () => {}; onNext = () => {}; private last = ''; private readonly $: Record<string, HTMLElement> = {}; private glad = 0;
  constructor(private readonly root: HTMLElement) {
    const e = this.el; e.className = 'feat'; e.id = 'activity-pill'; e.type = 'button'; e.innerHTML = `<i data-f="mark"></i><span class="feat-say"><b data-f="name"></b><small data-f="hint"></small></span><em data-f="count"></em><u><s></s></u>`; for (const n of e.querySelectorAll<HTMLElement>('[data-f]')) this.$[n.dataset.f!] = n; this.$.bar = e.querySelector('s')!;
    e.addEventListener('click', () => { e.blur(); this.onGesture(); this.onNext(); }); root.append(e);
  }
  /** @param o null where there is nothing to do, as among atoms and stars. */
  frame(o: { a: Activity; at: number; done: boolean; combo: number } | null) {
    this.root.classList.toggle('busied', !!o); if (!o) return; const { a, at, done, combo } = o, n = Math.min(a.goal, Math.floor(at + 1e-6)), count = `${n}/${a.goal}${a.unit ? ` ${a.unit}` : ''}`, key = `${a.id}|${n}|${done}|${combo}`;
    this.$.bar.style.transform = `scaleX(${(at / a.goal).toFixed(3)})`; if (key === this.last) return; this.last = key; this.$.mark.innerHTML = done ? TICK : FLAG; this.$.name.textContent = a.name; this.$.hint.textContent = a.hint; this.$.count.textContent = combo > 1 ? `${count} ×${combo}` : count; this.el.classList.toggle('done', done); this.el.title = `${a.hint}. Click for another`; this.el.setAttribute('aria-label', `Activity: ${a.name}. ${a.hint}. ${count}${done ? ', finished before' : ''}. Press for another`);
  }
  /** A small nod for every step along the way. */
  nod() { this.el.classList.remove('nod'); void this.el.offsetWidth; this.el.classList.add('nod'); clearTimeout(this.glad); this.glad = window.setTimeout(() => this.el.classList.remove('nod'), 500); }
}
