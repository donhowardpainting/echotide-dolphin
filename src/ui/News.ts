import './news.css';
import { FEATURES, UPDATE, updates, type FeatureId } from '../core/updates';
import { MICROBE_ICON } from '../microbe/MicrobeHUD';
import { svg } from './glyphs';
import { MAP_ICON } from './ExplorationHUD';
import { navHint } from './xbox';

/** One picture for each thing there is to try, for the card and for the line that suggests one. */
export const FEATURE_ICON: Record<FeatureId, string> = {
  microbe: MICROBE_ICON.bacterium, lab: svg('<path d="M9.500 3v6L4.500 18a2 2 0 0 0 1.800 3h11.400a2 2 0 0 0 1.800-3l-5-9V3M8 3h8M7 15h10"/>'), travel: MAP_ICON,
  ai: svg('<path d="M2.500 12c3.500-5 10-6 14.500-2l4-3v10l-4-3c-4.500 4-11 3-14.500-2z"/><circle cx="8" cy="11.500" r="1"/><path d="M12 3.500v2M9 4l.7 1.700M15 4l-.7 1.700"/>'),
};
/** What this version brought, and a way straight into each piece of it. Shown once by itself, then whenever the badge or the menu asks. */
export class News {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onGesture = () => {}; /** Take me there. */ onTry = (_: FeatureId) => {};
  constructor(root: HTMLElement) {
    const e = this.el; e.id = 'whats-new'; e.className = 'sheet news'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', `What's New in ECHOTIDE v${UPDATE}`);
    e.innerHTML = `<div class="sheet-card"><header><h2>What's New in ECHOTIDE v${UPDATE}</h2><button class="close" aria-label="Close what's new">×</button></header><ul>${FEATURES.map((f) => `<li data-feature="${f.id}"${f.fresh ? ' class="big"' : ''}><i>${FEATURE_ICON[f.id]}</i><div><b>${f.title}</b><em class="new-tag">New</em><p>${f.say}</p></div><button class="try" data-try="${f.id}" aria-label="Try it: ${f.title}">Try it</button></li>`).join('')}</ul><footer><button class="hush" data-hush>Hide New badges</button><button class="go" data-nav-first>Got it</button></footer></div>`;
    const shut = () => { this.onGesture(); this.toggle(false); }; e.querySelector('.sheet-card')!.append(navHint()); e.querySelector('.close')!.addEventListener('click', shut); e.querySelector('.go')!.addEventListener('click', shut); e.addEventListener('pointerdown', (v) => { if (v.target === e) shut(); }); root.append(e);
    for (const b of e.querySelectorAll<HTMLElement>('[data-try]')) b.addEventListener('click', () => { shut(); this.onTry(b.dataset.try as FeatureId); }); e.querySelector('[data-hush]')!.addEventListener('click', () => { this.onGesture(); for (const f of FEATURES) updates.dismiss(f.id); e.querySelector<HTMLElement>('.go')!.focus({ preventScroll: true }); }); updates.onChange(() => this.mark()); this.mark();
  }
  /** Badges on what has not been tried. */
  private mark() { for (const li of this.el.querySelectorAll<HTMLElement>('[data-feature]')) { const id = li.dataset.feature as FeatureId; li.querySelector<HTMLElement>('.new-tag')!.hidden = !updates.isNew(id); li.classList.toggle('tried', updates.tried(id)); } this.el.querySelector<HTMLElement>('[data-hush]')!.hidden = !updates.any; }
  get seen() { return updates.read; }
  /** Open it by itself the first time. Review links and automated browsers are left alone unless they ask with `?news=1`; `?news=0` never shows it. */
  greet(review: boolean, ask: string | null) { if (ask === '1') { this.toggle(true); return; } if (ask === '0' || review || navigator.webdriver || this.seen) return; this.toggle(true); /* once is once, even if the page is put away before it is answered */ updates.markRead(); }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; if (on) this.el.querySelector('.sheet-card')!.scrollTop = 0; else updates.markRead(); this.el.classList.toggle('on', on); this.onToggle(on); /* from the top, wherever the focus went */ if (on) this.el.querySelector('.sheet-card')!.scrollTop = 0; }
}
