import { COSMETICS, MILESTONES, SLOTS, type Slot, type Stat, type Trophies } from '../core/trophies';
import { COLLECTIBLES, LANDMARKS } from '../core/collectibles';
import { TROPHY } from './icons';
import { svg } from './glyphs';
import { navHint } from './xbox';

const GROUPS: [Stat, string, (n: number) => string][] = [['biomes', 'Biomes discovered', (n) => `${n} of 4`], ['leviathans', 'Leviathans defeated', String], ['rank', 'Best mastery rank', (n) => `Rank ${n}`], ['abilities', 'Abilities landed', (n) => n.toLocaleString('en')], ['photos', 'Photos snapped', String], ['collectibles', 'Collectibles found', (n) => `${n} of ${COLLECTIBLES.length}`], ['landmarks', 'Landmarks discovered', (n) => `${n} of ${LANDMARKS.length}`], ['activities', 'Activities completed', String]];
const TITLE: Record<Slot, string> = { trail: 'Trail', aura: 'Aura', crown: 'Crown', title: 'Title' }, LOCK = svg('<rect x="6" y="11" width="12" height="8.500" rx="2"/><path d="M8.500 11V8.500a3.500 3.500 0 0 1 7 0V11"/>'), TICK = svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>');

/** The Trophy Reef: what you have done down one side, what it lets you wear down the other. */
export class TrophyPanel {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onGesture = () => {}; onWear: (slot: Slot, ok: boolean) => void = () => {}; private drawn = -1; private readonly tip: HTMLElement;
  constructor(root: HTMLElement, private readonly t: Trophies) {
    const e = this.el; e.id = 'trophy-reef'; e.className = 'sheet reefs'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Trophy Reef');
    e.innerHTML = `<div class="sheet-card"><header>${TROPHY}<h2>Trophy Reef</h2><p class="reefs-sum"></p><button class="close" aria-label="Close the Trophy Reef">×</button></header><div class="reefs-body"><div class="reefs-done"></div><div class="reefs-wear"></div></div><footer><p class="reefs-tip" role="status"></p></footer></div>`; e.querySelector('footer')!.append(navHint()); this.tip = e.querySelector('.reefs-tip')!;
    e.querySelector('.close')!.addEventListener('click', () => { this.onGesture(); this.toggle(false); }); e.addEventListener('pointerdown', (v) => { if (v.target === e) this.toggle(false); });
    e.addEventListener('click', (v) => { const b = (v.target as Element).closest<HTMLElement>('[data-item]'); if (!b) return; this.onGesture(); const slot = b.dataset.slot as Slot, ok = t.wear(slot, b.dataset.item!); this.onWear(slot, ok); this.say(b); this.draw(); }); for (const k of ['pointerover', 'focusin']) e.addEventListener(k, (v) => { const b = (v.target as Element).closest<HTMLElement>('[data-item]'); if (b) this.say(b); }); root.append(e);
  }
  private say(b: HTMLElement) { const slot = b.dataset.slot as Slot, c = this.t.item(slot, b.dataset.item), m = MILESTONES.find((k) => k.id === c.need); this.tip.textContent = !this.t.has(slot, c.id) && m ? `${c.name} is locked. ${m.does}, now at ${this.t.value(m.stat)}` : this.t.worn[slot] === c.id ? `Wearing ${c.id === 'none' ? `no ${slot}` : c.name}` : `Choose ${c.id === 'none' ? `no ${slot}` : c.name}`; }
  private chip(slot: Slot, id: string) { return this.el.querySelector<HTMLElement>(`[data-slot=${slot}][data-item=${id}]`); }
  /** Redraw what has changed, keeping the buttons themselves so a controller never loses its place. */
  private draw() {
    const t = this.t; if (!this.chip('trail', 'bubble')) this.el.querySelector('.reefs-wear')!.innerHTML = SLOTS.map((s) => `<section><h3>${TITLE[s]}</h3><div class="wear ${s}" role="radiogroup" aria-label="${TITLE[s]}">${COSMETICS[s].map((c) => `<button role="radio" data-slot="${s}" data-item="${c.id}"${s === 'trail' && c.id === 'bubble' ? ' data-nav-first' : ''}><i style="background:${c.swatch}"><span></span></i><b>${c.name}</b></button>`).join('')}</div></section>`).join('');
    if (this.drawn === t.version) return; this.drawn = t.version; this.el.querySelector('.reefs-sum')!.textContent = `${t.earned} of ${MILESTONES.length} trophies`;
    this.el.querySelector('.reefs-done')!.innerHTML = GROUPS.map(([stat, name, say]) => { const v = t.value(stat), of = MILESTONES.filter((m) => m.stat === stat), next = of.find((m) => v < m.goal); return `<section class="cup" data-stat="${stat}"><header><h3>${name}</h3><b>${say(v)}</b></header><ol>${of.map((m) => `<li class="${t.done(m) ? 'on' : ''}" title="${m.does}"><i>${t.done(m) ? TICK : m.goal}</i><span>${m.name}</span></li>`).join('')}</ol><p>${next ? next.does : 'All done'}</p></section>`; }).join('');
    for (const s of SLOTS) for (const c of COSMETICS[s]) { const b = this.chip(s, c.id)!, own = t.has(s, c.id), on = t.worn[s] === c.id; b.setAttribute('aria-checked', String(on)); b.classList.toggle('locked', !own); b.querySelector('span')!.innerHTML = own ? (on ? TICK : '') : LOCK; b.setAttribute('aria-label', `${c.name}${own ? '' : ', locked'}`); b.title = own ? c.name : `${c.name}. ${MILESTONES.find((m) => m.id === c.need)?.does ?? ''}`; }
  }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; if (on) { this.drawn = -1; this.draw(); this.tip.textContent = 'Everything here is only for show. Your abilities stay the same'; this.el.querySelector('.sheet-card')!.scrollTop = 0; } this.el.classList.toggle('on', on); this.onToggle(on); }
  refresh() { if (this.open) this.draw(); }
}
