import type { Activity } from '../core/activities';
import { svg } from './glyphs';

const TICK = svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>'), WAY = svg('<path d="M12 4v16M6 10l6-6 6 6"/>'), FLAG = svg('<path d="M6 21V4M6 5c4-2.500 7 2.500 12 0v8c-5 2.500-8-2.500-12 0"/>');
/** The nearest thing still hidden: what sort, how far, and which way. `turn` is radians to the right of where the camera looks. */
export interface Way { what: string; metres: number; turn: number; /** Metres above you, or below. */ rise: number }
/** The goal tracker: what this animal could be doing and how far along it is, and the way to the nearest thing nobody has found yet. On a phone it is only the name, the count and the arrow. */
export class ActivityPill {
  readonly el = document.createElement('button'); onGesture = () => {}; onNext = () => {}; private last = ''; private readonly $: Record<string, HTMLElement> = {}; private glad = 0;
  constructor(private readonly root: HTMLElement) {
    const e = this.el; e.className = 'feat'; e.id = 'activity-pill'; e.type = 'button'; e.innerHTML = `<i data-f="mark"></i><span class="feat-say"><b data-f="name"></b><small data-f="hint"></small></span><em data-f="count"></em><span class="feat-way" data-f="way"><i data-f="arrow">${WAY}</i><b data-f="what"></b><em data-f="far"></em></span><u><s></s></u>`; for (const n of e.querySelectorAll<HTMLElement>('[data-f]')) this.$[n.dataset.f!] = n; this.$.bar = e.querySelector('s')!;
    e.addEventListener('click', () => { e.blur(); this.onGesture(); this.onNext(); }); root.append(e);
  }
  /** @param o null where there is nothing to do, as among atoms and stars. */
  frame(o: { a: Activity; at: number; done: boolean; combo: number } | null, way: Way | null = null) {
    this.root.classList.toggle('busied', !!o); if (!o) return; this.lead(way); const { a, at, done, combo } = o, n = Math.min(a.goal, Math.floor(at + 1e-6)), count = `${n}/${a.goal}${a.unit ? ` ${a.unit}` : ''}`, key = `${a.id}|${n}|${done}|${combo}`;
    this.$.bar.style.transform = `scaleX(${(at / a.goal).toFixed(3)})`; if (key === this.last) return; this.last = key; this.$.mark.innerHTML = done ? TICK : FLAG; this.$.name.textContent = a.name; this.$.hint.textContent = a.hint; this.$.count.textContent = combo > 1 ? `${count} ×${combo}` : count; this.el.classList.toggle('done', done); this.el.title = `${a.hint}. Click for another`; this.el.setAttribute('aria-label', `Activity: ${a.name}. ${a.hint}. ${count}${done ? ', finished before' : ''}. Press for another`);
  }
  private lead(w: Way | null) {
    const $ = this.$; this.el.classList.toggle('found', !w); if (!w) { this.put('what', 'Everything here is found'); this.put('far', ''); return; } const up = w.rise > Math.max(3, w.metres * 0.35) ? ' ↑' : w.rise < -Math.max(3, w.metres * 0.35) ? ' ↓' : '', a = `rotate(${w.turn.toFixed(2)}rad)`; if ($.arrow.style.transform !== a) $.arrow.style.transform = a; this.put('what', w.what); this.put('far', `${w.metres < 10 ? w.metres.toFixed(1) : w.metres.toFixed(0)} m${up}`); this.el.classList.toggle('near', w.metres < 14);
  }
  private put(k: string, v: string) { const e = this.$[k]; if (e.textContent !== v) e.textContent = v; }
  /** Finished, or found: the whole piece lights up. */
  cheer() { this.el.classList.remove('win'); void this.el.offsetWidth; this.el.classList.add('win'); clearTimeout(this.won); this.won = window.setTimeout(() => this.el.classList.remove('win'), 1500); } private won = 0;
  /** A small nod for every step along the way. */
  nod() { this.el.classList.remove('nod'); void this.el.offsetWidth; this.el.classList.add('nod'); clearTimeout(this.glad); this.glad = window.setTimeout(() => this.el.classList.remove('nod'), 500); }
}
