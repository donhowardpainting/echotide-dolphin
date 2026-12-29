import { BEAST, CAMERA, TROPHY } from './icons';
import { svg } from './glyphs';
import { glyph } from './xbox';

const KEY = 'echotide.news', VERSION = '10';
const ITEMS: [string, string, string][] = [
  [svg('<path d="M3 17c3-3 5-3 8 0s6 3 10 0M7 13c-1.500-3 0-5-1-8M12 13c1.500-3-.5-5 .5-9M17 13c-1-3 1-4.500 0-7"/>'), 'Four biomes', 'Coral shallows, a kelp canyon with fast currents, a glowing abyss with vents to ride, and a shipwreck full of crates to break. Open Travel to go straight there.'],
  [BEAST, 'Leviathans', 'A Kraken, a Megalodon and an Abyssal Leviathan come hunting. Hit the weak points that light up before they strike.'],
  [TROPHY, 'Trophy Reef', 'Milestones open new trails, auras, crowns and titles to wear. A few are yours already.'],
  [CAMERA, 'Photo Mode', 'Freeze the moment, orbit the camera, choose a filter and save a picture.'],
];
/** What changed in this version. Shown once to each browser, then whenever the badge is pressed. */
export class News {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onGesture = () => {};
  constructor(root: HTMLElement) {
    const e = this.el, key = (k: string, g: Parameters<typeof glyph>[0], t: string) => `<span><kbd class="k">${k}</kbd><span class="x">${glyph(g)}</span>${t}</span>`; e.id = 'whats-new'; e.className = 'sheet news'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', "What's New in ECHOTIDE v9 & v10");
    e.innerHTML = `<div class="sheet-card"><header><h2>What's New in ECHOTIDE v9 &amp; v10</h2><button class="close" aria-label="Close what's new">×</button></header><ul>${ITEMS.map(([i, t, d]) => `<li>${i}<div><b>${t}</b><p>${d}</p></div></li>`).join('')}</ul><p class="news-keys">${key('C', 'right', 'travel')}${key('Y', 'menu', 'call a Leviathan')}${key('U', 'R3', 'aim at it')}<span><kbd class="k">K</kbd><span class="x">${glyph('LB')}${glyph('view')}</span>trophies</span><span><kbd class="k">P</kbd><span class="x">hold ${glyph('view')}</span>photo</span><span><kbd class="k">M</kbd><span class="x">${glyph('LB')}${glyph('menu')}</span>mute</span></p><footer><button class="go" data-nav-first>Dive in</button></footer></div>`;
    const shut = () => { this.onGesture(); this.toggle(false); }; e.querySelector('.close')!.addEventListener('click', shut); e.querySelector('.go')!.addEventListener('click', shut); e.addEventListener('pointerdown', (v) => { if (v.target === e) shut(); }); root.append(e);
  }
  get seen() { try { return localStorage.getItem(KEY) === VERSION; } catch { return true; } }
  /** Open it by itself the first time. Review links and automated browsers are left alone unless they ask with `?news=1`; `?news=0` never shows it. */
  greet(review: boolean, ask: string | null) { if (ask === '1') { this.toggle(true); return; } if (ask === '0' || review || navigator.webdriver || this.seen) return; this.toggle(true); }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; if (on) this.el.querySelector('.sheet-card')!.scrollTop = 0; else try { localStorage.setItem(KEY, VERSION); } catch { /* private mode */ } this.el.classList.toggle('on', on); this.onToggle(on); }
}
