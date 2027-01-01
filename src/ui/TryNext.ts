import { updates, type Feature, type FeatureId } from '../core/updates';
import { settings } from '../core/Settings';
import { FEATURE_ICON } from './News';

/** Seconds of quiet before it speaks, how long it stays, and how long until it asks again. */ const WAIT = 12, STAY = 22, REST = 170, /** On a phone it is one quiet line, said once in a visit. */ BRIEF = 7;
/** One thing worth trying next, in the row where the goal usually is, for a little while. It never covers anything: it takes that row's place, and goes wherever that row would go. */
export class TryNext {
  readonly el = document.createElement('div'); onGesture = () => {}; onTry = (_: FeatureId) => {}; /** Never by itself in a review or an automated browser, unless asked. */ on: boolean; private t = -WAIT; private now: Feature | null = null;
  constructor(private readonly root: HTMLElement, review: boolean, ask: string | null) {
    this.on = ask === '1' || (ask !== '0' && !review && !navigator.webdriver); const e = this.el; e.className = 'feat tn'; e.id = 'try-next'; e.innerHTML = '<button class="tn-go"><i></i><span><small>Try next</small><b></b></span></button><button class="tn-x" aria-label="Not now">×</button>'; root.append(e);
    e.querySelector('.tn-go')!.addEventListener('click', () => { const f = this.now; this.onGesture(); this.hide(); if (f) this.onTry(f.id); }); e.querySelector('.tn-x')!.addEventListener('click', () => { this.onGesture(); if (this.now) updates.dismiss(this.now.id); this.hide(); }); updates.onChange(() => { if (this.now && updates.next?.id !== this.now.id) this.hide(); });
  }
  get shown() { return this.now; } hide() { this.now = null; this.t = -REST; this.root.classList.remove('trying'); }
  /** Now, whatever the time. */ show() { const f = updates.next; if (!f) return false; this.now = f; this.t = 0; const e = this.el; e.querySelector('i')!.innerHTML = FEATURE_ICON[f.id]; e.querySelector('b')!.textContent = f.short; e.querySelector('.tn-go')!.setAttribute('aria-label', `Try next: ${f.short}`); this.root.classList.add('trying'); return true; }
  /** @param quiet nothing else is being said or asked. */
  frame(dt: number, quiet: boolean) { if (this.now) { this.t += dt; if (settings.neat && this.t > BRIEF) { this.hide(); this.on = false; return; } if (this.t > STAY && !this.el.matches(':hover, :focus-within')) this.hide(); return; } if (!this.on || !updates.any) return; if (this.t < -0.01 && !quiet && this.t > -WAIT) this.t = -4; else this.t += dt; if (this.t >= 0 && quiet) this.show(); }
}
