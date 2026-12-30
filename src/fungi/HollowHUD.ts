import { keyFor } from '../core/Settings';
import { svg } from '../ui/glyphs';
import './hollow.css';

const I = {
  pulse: svg('<circle cx="12" cy="12" r="2.200"/><path d="M12 9.800V3M12 14.200V21M9.800 12H3M14.200 12H21M10.400 10.400 5.500 5.500M13.600 13.600l4.900 4.900M13.600 10.400l4.900-4.900M10.400 13.600l-4.900 4.900"/>'),
  oat: svg('<path d="M12 21c-4.500-2-6-6-5-11 4 0 6 2 7 5M12 21c4-3 5.500-8 2.500-17-3.500 2-5 5-4.500 8"/>'),
  leave: svg('<path d="M12 20V5M6 11l6-6 6 6"/>'), cap: svg('<path d="M3 12c0-5 4-8.500 9-8.500s9 3.500 9 8.500c-3 1.200-15 1.200-18 0M10 12.800V20h4v-7.200"/>'),
};
export interface HollowView { on: boolean; who: string; goal: string; done: number; of: number; /** What there is to do right here. */ hint: string; oat: string; canPulse: boolean; canOat: boolean; touch: boolean }

/** What to do next, and the three things you can do down there. */
export class HollowHUD {
  readonly el = document.createElement('div'); onPulse = () => {}; onOat = () => {}; onLeave = () => {}; onGesture = () => {}; private readonly q: <T extends HTMLElement = HTMLElement>(s: string) => T; private was = '';
  constructor(private readonly root: HTMLElement) {
    const e = this.el; e.className = 'hollow-hud'; e.innerHTML = `<section class="hw-goal" id="hollow-goal" aria-live="polite">${I.cap}<div><small></small><b></b><i><u></u></i></div></section><p id="hollow-hint" class="hw-hint" role="status"></p>
<div class="hw-acts"><button id="hollow-pulse">${I.pulse}<span>Send a pulse</span><kbd></kbd></button><button id="hollow-oat">${I.oat}<span>Drop an oat</span><kbd>F</kbd></button><button id="hollow-leave" aria-label="Leave the Hollow">${I.leave}<span>Leave</span><kbd>X</kbd></button></div>`;
    root.append(e); this.q = <T extends HTMLElement>(s: string) => e.querySelector<T>(s)!; const on = (id: string, f: () => void) => { const b = this.q(id); b.addEventListener('click', () => { this.onGesture(); b.blur(); f(); }); }; on('#hollow-pulse', () => this.onPulse()); on('#hollow-oat', () => this.onOat()); on('#hollow-leave', () => this.onLeave());
  }
  frame(v: HollowView) {
    const k = JSON.stringify(v); if (k === this.was) return; this.was = k; this.root.classList.toggle('hollow', v.on); if (!v.on) return; const g = this.q('#hollow-goal'); g.querySelector('small')!.textContent = v.who; g.querySelector('b')!.textContent = v.goal; g.querySelector<HTMLElement>('u')!.style.width = `${(v.done / Math.max(1, v.of)) * 100}%`;
    const h = this.q('#hollow-hint'); if (v.hint) h.textContent = v.hint; h.classList.toggle('on', !!v.hint); this.q('#hollow-pulse').classList.toggle('ready', v.canPulse); this.q('#hollow-oat').classList.toggle('ready', v.canOat); this.q('#hollow-oat span').textContent = v.oat; this.q('#hollow-pulse kbd').textContent = keyFor('become');
  }
}
