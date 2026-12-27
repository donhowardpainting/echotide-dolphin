import { COUNTRIES, COUNTRY_IDS, type CountryId } from '../core/countries';

const rgb = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(255 * Math.pow(Math.min(1, v), 1 / 2.2))).join(' ')})`;

/** One compact sheet: five coasts, one tap to fly there. */
export class CountryPicker {
  readonly el = document.createElement('section'); open = false; private cards: HTMLButtonElement[] = [];
  onPick = (_: CountryId) => {}; onGesture = () => {}; onToggle = (_: boolean) => {};
  constructor(parent: HTMLElement) {
    this.el.className = 'world'; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Travel to a country');
    const head = document.createElement('header'), t = document.createElement('h2'), x = document.createElement('button'); t.textContent = 'Fly to'; x.className = 'close'; x.setAttribute('aria-label', 'Close'); x.textContent = '×'; head.append(t, x); this.el.append(head); this.press(x, () => this.toggle(false));
    COUNTRY_IDS.forEach((id, i) => {
      const c = COUNTRIES[id], b = document.createElement('button'), sw = document.createElement('i'), txt = document.createElement('span'), n = document.createElement('b'), d = document.createElement('small'), k = document.createElement('kbd'); b.className = 'land'; b.dataset.country = id;
      sw.style.background = `linear-gradient(${rgb(c.sky.zenith)} 0 18%, ${rgb(c.sky.horizon)} 46%, ${rgb(c.land.sand)} 46% 56%, ${c.water.surf} 56%, ${c.water.pelagic})`; n.textContent = c.name; const em = document.createElement('em'); em.textContent = c.place; n.append(em); d.textContent = c.blurb; k.textContent = String(i + 1); txt.append(n, d); b.append(sw, txt, k); this.press(b, () => { this.toggle(false); this.onPick(id); }); this.el.append(b); this.cards.push(b);
    });
    parent.append(this.el);
  }
  /** Fire on release so a scroll or slide off the card cancels; keyboard clicks work too. */
  private press(e: HTMLElement, f: () => void) { e.addEventListener('click', () => { this.onGesture(); f(); }); }
  toggle(on = !this.open) { this.open = on; this.el.classList.toggle('on', on); this.onToggle(on); }
  current(id: CountryId) { for (const b of this.cards) { const on = b.dataset.country === id; b.classList.toggle('here', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); } }
}
