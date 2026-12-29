import { COMPASS } from './icons';
import { PAD_ICON } from './PadToast';
import { GEAR } from './PauseHub';
import { svg } from './glyphs';
import { glyph } from './xbox';

const KEY = 'echotide.news', VERSION = '12';
const ITEMS: [string, string, string][] = [
  [svg('<path d="M12 3v18M6 9l6-6 6 6M6 15l6 6 6-6"/>'), 'Up is up', 'Press Up and every swimmer and flier climbs. Press Down and it dives. Turn at the same time, on keys, mouse or thumb.'],
  [PAD_ICON, 'Made for an Xbox controller too', 'The left stick flies like a plane: pull back to climb, or flip it in Settings. The right stick looks around. Y becomes, the bumpers change animal, Menu opens everything.'],
  [GEAR, 'Controls & Settings', 'Every key can be moved. Invert pitch, look sensitivity, camera distance, mouse aim and vibration are yours to set. Classic controls are still there.'],
  [svg('<path d="M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z"/>'), 'One menu for everything', 'The Menu button, Esc or Start. Arrow keys, a D-pad or a thumb all work, and Esc or B always goes back.'],
  [COMPASS, 'A goal tracker that points the way', 'The line under your name shows what to try, and an arrow to the nearest thing still hidden.'],
];
/** What changed in this version. Shown once to each browser, then whenever the badge is pressed. */
export class News {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onGesture = () => {};
  constructor(root: HTMLElement) {
    const e = this.el, key = (k: string, g: Parameters<typeof glyph>[0], t: string) => `<span><kbd class="k">${k}</kbd><span class="x">${glyph(g)}</span>${t}</span>`; e.id = 'whats-new'; e.className = 'sheet news'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', "What's New in ECHOTIDE v12");
    e.innerHTML = `<div class="sheet-card"><header><h2>What's New in ECHOTIDE v12</h2><button class="close" aria-label="Close what's new">×</button></header><ul>${ITEMS.map(([i, t, d]) => `<li>${i}<div><b>${t}</b><p>${d}</p></div></li>`).join('')}</ul><p class="news-keys">${key('Esc', 'menu', 'menu')}${key('G', 'view', 'explorer’s log')}${key('N', 'right', 'travel')}${key('E', 'Y', 'become')}${key('Q', 'X', 'signature ability')}</p><footer><button class="go" data-nav-first>Dive in</button></footer></div>`;
    const shut = () => { this.onGesture(); this.toggle(false); }; e.querySelector('.close')!.addEventListener('click', shut); e.querySelector('.go')!.addEventListener('click', shut); e.addEventListener('pointerdown', (v) => { if (v.target === e) shut(); }); root.append(e);
  }
  get seen() { try { return localStorage.getItem(KEY) === VERSION; } catch { return true; } }
  /** Open it by itself the first time. Review links and automated browsers are left alone unless they ask with `?news=1`; `?news=0` never shows it. */
  greet(review: boolean, ask: string | null) { if (ask === '1') { this.toggle(true); return; } if (ask === '0' || review || navigator.webdriver || this.seen) return; this.toggle(true); }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; if (on) this.el.querySelector('.sheet-card')!.scrollTop = 0; else try { localStorage.setItem(KEY, VERSION); } catch { /* private mode */ } this.el.classList.toggle('on', on); this.onToggle(on); }
}
