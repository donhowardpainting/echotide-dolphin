import { BIOMES, BIOME_IDS, type BiomeId } from '../core/biomes';
import { navHint } from './xbox';
import { ERAS, ERA_IDS, type EraId } from '../core/eras';
import { COUNTRIES, COUNTRY_IDS, type CountryId } from '../core/countries';

const rgb = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2))).join(' ')})`;

const ERA_KEY: Record<EraId, string> = { 'modern-ocean': '', savanna: '6', cretaceous: '7' };
const SEA: Record<BiomeId, string> = { shallows: 'linear-gradient(#bdf7f0, #35c8cf 45%, #ff8f7a)', kelp: 'linear-gradient(#5fd6a0, #0c5a48 60%, #6a8a1c)', abyss: 'radial-gradient(circle at 32% 55%, #38f0ff 0 9%, transparent 26%), radial-gradient(circle at 72% 40%, #ff4fd8 0 8%, transparent 26%), #0b1250', wreck: 'linear-gradient(#8fb6c6, #2a4e66 58%, #8a5a2c)' };
/** One compact sheet: three eras and five coasts, one tap to go. */
export class CountryPicker {
  readonly el = document.createElement('section'); open = false; private cards: HTMLButtonElement[] = []; private eras: HTMLButtonElement[] = []; private now: EraId = 'modern-ocean'; private coast: CountryId | '' = ''; private bios: HTMLButtonElement[] = []; private water: BiomeId | '' = ''; onBiome = (_: BiomeId) => {};
  onPick = (_: CountryId) => {}; onEra = (_: EraId) => {}; onGesture = () => {}; onToggle = (_: boolean) => {};
  constructor(parent: HTMLElement) {
    this.el.className = 'world'; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Travel to another era or coast');
    const head = document.createElement('header'), t = document.createElement('h2'), x = document.createElement('button'); t.textContent = 'Fly to'; x.className = 'close'; x.setAttribute('aria-label', 'Close'); x.textContent = '×'; head.append(t, x); this.el.append(head); this.press(x, () => this.toggle(false));
    const eras = document.createElement('div'); eras.id = 'era-switcher'; eras.className = 'eras'; eras.setAttribute('role', 'group'); eras.setAttribute('aria-label', 'Travel to another era'); t.textContent = 'Travel through time';
    ERA_IDS.forEach((id) => { const E = ERAS[id], b = document.createElement('button'), sw = document.createElement('i'), n = document.createElement('span'), w = document.createElement('small'); b.dataset.era = id; b.title = `${E.name}. ${E.blurb}`; sw.style.background = E.swatch; n.textContent = E.short; w.textContent = E.time; n.append(w); b.append(sw, n); if (ERA_KEY[id]) { const k = document.createElement('kbd'); k.textContent = ERA_KEY[id]; b.append(k); } this.press(b, () => { this.toggle(false); this.onEra(id); }); eras.append(b); this.eras.push(b); }); this.el.append(eras);
    const wet = document.createElement('h3'), bios = document.createElement('div'); wet.textContent = 'Or swim to a biome'; bios.id = 'biome-switcher'; bios.className = 'bios'; bios.setAttribute('role', 'group'); bios.setAttribute('aria-label', 'Travel to a biome'); for (const id of BIOME_IDS) { const D = BIOMES[id], b = document.createElement('button'), sw = document.createElement('i'), n = document.createElement('span'); b.dataset.biome = id; b.title = `${D.name}. ${D.blurb}`; sw.style.background = SEA[id]; n.textContent = D.short; b.append(sw, n); this.press(b, () => { this.toggle(false); this.onBiome(id); }); bios.append(b); this.bios.push(b); } this.el.append(wet, bios);
    const sub = document.createElement('h3'); sub.textContent = 'Or fly to a coast'; this.el.append(sub);
    COUNTRY_IDS.forEach((id, i) => {
      const c = COUNTRIES[id], b = document.createElement('button'), sw = document.createElement('i'), txt = document.createElement('span'), n = document.createElement('b'), d = document.createElement('small'), k = document.createElement('kbd'); b.className = 'land'; b.dataset.country = id;
      sw.style.background = `linear-gradient(${rgb(c.sky.zenith)} 0 18%, ${rgb(c.sky.horizon)} 46%, ${rgb(c.land.sand)} 46% 56%, ${c.water.surf} 56%, ${c.water.pelagic})`; n.textContent = c.name; const em = document.createElement('em'); em.textContent = c.place; n.append(em); d.textContent = c.blurb; k.textContent = String(i + 1); txt.append(n, d); b.append(sw, txt, k); this.press(b, () => { this.toggle(false); this.onPick(id); }); this.el.append(b); this.cards.push(b);
    });
    this.el.append(navHint()); parent.append(this.el);
  }
  /** Fire on release so a scroll or slide off the card cancels; keyboard clicks work too. */
  private press(e: HTMLElement, f: () => void) { e.addEventListener('click', () => { this.onGesture(); f(); }); }
  toggle(on = !this.open) { this.open = on; this.el.classList.toggle('on', on); this.onToggle(on); }
  /** Mark one place as here: an era on land, or the ocean and its coast. */
  era(id: EraId) { this.now = id; this.mark(); }
  /** Where in the sea, or null away from it. */ biome(id: BiomeId | null) { if (this.water === (id ?? '')) return; this.water = id ?? ''; this.mark(); }
  current(id: CountryId) { this.coast = id; this.mark(); }
  private mark() { const set = (b: HTMLElement, on: boolean) => { b.classList.toggle('here', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }; for (const b of this.eras) set(b, b.dataset.era === this.now); for (const b of this.cards) set(b, this.now === 'modern-ocean' && b.dataset.country === this.coast); for (const b of this.bios) set(b, b.dataset.biome === this.water); }
}
