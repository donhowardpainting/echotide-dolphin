import { COUNTRIES, COUNTRY_IDS, type CountryId } from '../core/countries';

export interface BeaconPoint { id: CountryId; x: number; y: number; show: boolean; focus: boolean }
/** Slide visible labels apart vertically until none touch: `w` by `h` is the room each one needs. */
export function spread(pts: BeaconPoint[], w: number, h: number, top: number, bottom: number) {
  const on = pts.filter((p) => p.show);
  for (let pass = 0; pass < 12; pass++) {
    let moved = false;
    for (const [i, a] of on.entries()) for (const b of on.slice(i + 1)) {
      const gap = h - Math.abs(a.y - b.y); if (gap <= 0.5 || Math.abs(a.x - b.x) >= w) continue;
      const [hi, lo] = a.y <= b.y ? [a, b] : [b, a]; hi.y = Math.max(top, hi.y - gap / 2); lo.y = Math.min(bottom, Math.max(lo.y, hi.y + h)); hi.y = Math.max(top, Math.min(hi.y, lo.y - h)); moved = true;
    }
    if (!moved) break;
  }
  return pts;
}
/** Labels for the lights on the ocean planet. Real buttons, so they can be clicked, tapped or tabbed to. */
export class Beacons {
  private el = new Map<CountryId, HTMLButtonElement>(); onPick = (_: CountryId) => {}; onGesture = () => {};
  constructor(parent: HTMLElement) {
    for (const id of COUNTRY_IDS) {
      const b = document.createElement('button'), n = document.createElement('b'), k = document.createElement('kbd'); b.className = 'beacon'; b.dataset.beacon = id; n.textContent = COUNTRIES[id].name; k.textContent = 'Z'; k.dataset.pad = 'down'; b.append(k, n); b.setAttribute('aria-label', `Travel to ${COUNTRIES[id].name}`); parent.append(b); this.el.set(id, b);
      b.addEventListener('click', () => { this.onGesture(); this.onPick(id); });
    }
  }
  frame(pts: BeaconPoint[] | null) {
    for (const [id, b] of this.el) { const p = pts?.find((q) => q.id === id), on = !!p?.show; b.classList.toggle('on', on); b.tabIndex = on ? 0 : -1; b.classList.toggle('focus', on && !!p?.focus); if (!p || !on) continue; b.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, 0)`; }
  }
}
