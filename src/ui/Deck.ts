import './deck.css';
import type { Effect } from '../core/WorldState';
import { svg } from './glyphs';

export interface DeckItem { id: string; label: string; sub: string; on: boolean; ready: boolean; at: boolean; /** Letters in place of a picture. */ glyph?: string; color?: string }
export interface DeckModel { scale: string; title: string; note: string; meter: { label: string; k: number }; items: DeckItem[] }
export interface GodItem { id: string; label: string; on: boolean; at: boolean }
const ICON: Record<string, string> = {
  moon: '<path d="M18.500 14.500A7.500 7.500 0 1 1 10 5a6 6 0 0 0 8.500 9.500z"/>', storm: '<path d="M12 9.500a2.500 2.500 0 1 0 2.500 2.500"/><path d="M12 5.500A6.500 6.500 0 0 1 18.500 12c0 4-3 7-7.500 8M12 18.500A6.500 6.500 0 0 1 5.500 12c0-4 3-7 7.500-8"/>', meteor: '<circle cx="8" cy="16" r="4"/><path d="m11.500 12.500 8-8M8.500 9.500l5-5M14.500 15.500l5-5"/>', crack: '<path d="M4 7h16v10H4z"/><path d="m13 7-3 4 4 2-3 4"/>', ice: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500"/>', tropic: '<path d="M12 21c0-6 .5-9 2-12M14 9c-3-4-7-3-9-1 4-.5 6 0 9 1zM14 9c1-4 5-5 7-4-3 1-5 2-7 4zM14 9c4-1 6 2 6 5-1.500-3-3.500-4.500-6-5zM14 9c-3 0-5 2-5 5 1.500-2.500 3-4 5-5z"/>',
  flare: '<circle cx="8" cy="13" r="4.500"/><path d="M12 9.500c2-5 7-5 8 0M12.500 14c3-1.500 6-1 7.500 2"/>', sling: '<circle cx="12" cy="12" r="2.500"/><path d="M4 18C2 10 8 4 15 5M20 6c2 8-4 14-11 13"/><path d="m12 3 3.500 2-2.500 3M12 21l-3-2 2.500-3"/>', nova: '<path d="M12 2.500 13.800 9l6.200-3-3.500 6L22 14l-6.500 1 1 6-4.500-4.500L7.500 21l1-6L2 14l5.500-2L4 6l6.200 3z"/>',
  apex: '<path d="M3 15c5 0 7-3 9-9 2 6 4 9 9 9-4 1-6 1.500-9 4-3-2.500-5-3-9-4z"/>', abyss: '<path d="M3 12c4-6 14-6 18 0-4 6-14 6-18 0z"/><circle cx="12" cy="12" r="2.500"/><path d="m4 20 16-16"/>', tides: '<path d="M3 15c4 0 4-9 10-9 4 0 5 3 3 5-1.500-1.500-4-.5-4 1.500 0 1.700 2 2.500 9 2.500M3 19.500h18"/>', turbo: '<path d="M13 2.500 5 13.500h6l-1 8 8-11h-6z"/>', exit: '<path d="m6 6 12 12M18 6 6 18"/>',
};
export const GOD_ICON = svg('<path d="m3.500 8 4.500 4 4-7 4 7 4.500-4-1.700 10H5.200z"/><path d="M5.500 21h13"/>');
const LINK = svg('<circle cx="6" cy="12" r="2.500"/><circle cx="18" cy="6" r="2.500"/><circle cx="18" cy="18" r="2.500"/><path d="m8.300 10.900 7.400-3.700M8.300 13.100l7.400 3.700"/>');

/** The powers at a cosmic scale along the bottom, the God bar along the top, and a badge that says what all of it has done to the world below. */
export class Deck {
  readonly el = document.createElement('section'); readonly bar = document.createElement('nav'); readonly badge = document.createElement('button'); onPick = (_: string) => {}; onGod = (_: string) => {}; onGesture = () => {}; private readonly $: Record<string, HTMLElement> = {}; private last: Record<string, string> = {};
  /** The clear height between the God bar and the deck: [bottom of one, top of the other], 0 where there is none. */ get room(): [number, number] { return [this.bar.offsetHeight ? this.bar.offsetTop + this.bar.offsetHeight : 0, this.el.offsetHeight ? this.el.offsetTop : 0]; }
  constructor(private readonly root: HTMLElement) {
    this.el.className = 'deck'; this.el.id = 'scale-deck'; this.el.innerHTML = `<header><h2 data-d="title"></h2><p class="deck-meter"><span data-d="label"></span><i><u data-d="fill"></u></i></p><small data-d="note"></small><p class="deck-keys"><span><kbd data-pad="R3">[ ]</kbd>choose</span><span><kbd data-pad="X">F</kbd><b data-d="verb"></b></span><span data-d="second"><kbd data-pad="Y">E</kbd>forge</span><span data-d="moon"><kbd data-pad="LT">Q</kbd><kbd data-pad="RT">T</kbd>Moon in, out</span></p></header><div class="deck-row" data-d="row" role="toolbar" aria-label="Powers"></div><p class="deck-below" data-d="below"></p>`;
    this.bar.className = 'gbar'; this.bar.id = 'god-bar'; this.bar.setAttribute('aria-label', 'God mode'); this.badge.className = 'wbadge'; this.badge.id = 'world-badge'; this.badge.setAttribute('aria-label', 'Cross-scale world state'); this.badge.innerHTML = `${LINK}<b></b><span></span>`;
    root.append(this.el, this.bar, this.badge); this.el.querySelectorAll<HTMLElement>('[data-d]').forEach((e) => (this.$[e.dataset.d!] = e));
    const press = (host: HTMLElement, f: (id: string) => void) => { host.addEventListener('pointerdown', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-act]'); if (!b) return; e.preventDefault(); e.stopPropagation(); this.onGesture(); f(b.dataset.act!); }); host.addEventListener('click', (e) => { if (e.detail) return; const b = (e.target as Element).closest<HTMLElement>('[data-act]'); if (b) { this.onGesture(); f(b.dataset.act!); } }); };
    press(this.$.row, (i) => this.onPick(i)); press(this.bar, (i) => this.onGod(i)); this.badge.addEventListener('click', () => { this.onGesture(); this.badge.blur(); this.root.classList.toggle('wb-open'); });
  }
  private set(k: string, v: string) { if (this.last[k] === v) return; this.last[k] = v; this.$[k].textContent = v; }
  /** Buttons keep their place while what they say changes, so a press is never lost to a redraw. */
  private row(host: HTMLElement, key: string, items: { id: string; label: string; on: boolean; at: boolean; sub?: string; ready?: boolean; glyph?: string; color?: string }[], pad: boolean) {
    const ids = items.map((i) => i.id).join(); if (this.last[key] !== ids) { this.last[key] = ids; host.innerHTML = items.map((i) => `<button data-act="${i.id}"><i>${i.glyph ? `<em>${i.glyph}</em>` : svg(ICON[i.id])}</i><span></span><small></small></button>`).join(''); }
    [...host.children].forEach((b, n) => { const i = items[n], s = `${i.label}|${i.sub ?? ''}|${i.on}|${i.at}|${i.ready}|${pad}`, e = b as HTMLElement; if (e.dataset.s === s) return; e.dataset.s = s; e.children[1].textContent = i.label; e.children[2].textContent = i.sub ?? ''; e.classList.toggle('on', i.on); e.classList.toggle('at', i.at); e.classList.toggle('dim', i.ready === false); e.setAttribute('aria-pressed', String(i.on)); e.setAttribute('aria-label', i.sub ? `${i.label}, ${i.sub}` : i.label); if (i.color) e.style.setProperty('--el', i.color); });
  }
  frame(m: DeckModel | null, god: GodItem[] | null, effects: Effect[], pad: boolean) {
    const c = this.root.classList, fx = effects.map((e) => `${e.id}:${e.label}`).join(); c.toggle('decked', !!m); c.toggle('godly', !!god); c.toggle('worldly', effects.length > 0 && !m); if (!effects.length || m) c.remove('wb-open');
    if (m) { this.el.dataset.scale = m.scale; this.set('title', m.title); this.set('label', m.meter.label); this.set('note', m.note); this.set('verb', m.scale === 'atom' ? 'smash' : 'use'); this.$.second.hidden = m.scale !== 'atom'; this.$.moon.hidden = m.scale !== 'planet'; const k = m.meter.k.toFixed(3); if (this.last.k !== k) { this.last.k = k; this.$.fill.style.transform = `scaleX(${k})`; this.$.fill.classList.toggle('full', m.meter.k >= 1); } this.row(this.$.row, `row-${m.scale}`, m.items, pad); for (const s of ['atom', 'planet', 'star']) if (s !== m.scale) delete this.last[`row-${s}`]; }
    if (god) this.row(this.bar, 'god', god, pad); if (this.last.fx !== fx) { this.last.fx = fx; this.badge.children[1].textContent = String(effects.length); this.badge.children[2].innerHTML = effects.map((e) => `<i data-fx="${e.id}">${e.label}</i>`).join(''); this.$.below.innerHTML = effects.length ? `<b>World below</b>${effects.map((e) => `<i data-fx="${e.id}">${e.label}</i>`).join('')}` : '<b>World below</b><span>Untouched so far</span>'; }
  }
}
