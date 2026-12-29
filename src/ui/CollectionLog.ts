import { activitiesOf, ACTIVE_FORMS, ACTIVITIES, type Feats } from '../core/activities';
import { CATEGORIES, COLLECTIBLES, LANDMARKS, REGION_IDS, REGIONS, share, type Collection, type Region } from '../core/collectibles';
import type { FormId } from '../core/forms';
import { portrait, svg } from './glyphs';
import { COMPASS, KIND, PEAK } from './icons';
import { navHint } from './xbox';

type Tab = 'items' | 'places' | 'deeds';
const TABS: [Tab, string][] = [['items', 'Collectibles'], ['places', 'Landmarks'], ['deeds', 'Activities']], TICK = svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>');
const bar = (pct: number, color = 'var(--sol)') => `<u class="lg-bar"><s style="width:${pct}%;background:${color}"></s></u>`;

/** The Explorer's Log: how much of the world you have seen, what you found in it, and what each animal has done. */
export class CollectionLog {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onGesture = () => {}; private tab: Tab = 'items'; private only: Region | null = null; private drawn = '';
  constructor(root: HTMLElement, private readonly log: Collection, private readonly feats: Feats, private readonly who: () => FormId, private readonly nameOf: (f: FormId) => string) {
    const e = this.el; e.id = 'collection-log'; e.className = 'sheet logbook'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Explorer’s Log');
    e.innerHTML = `<div class="sheet-card"><header>${COMPASS}<h2>Explorer’s Log</h2><button class="close" aria-label="Close the Explorer’s Log">×</button></header><div class="lg-all"><b></b><div><span></span><div class="lg-total" role="progressbar" aria-label="Overall exploration" aria-valuemin="0" aria-valuemax="100"></div></div></div><div class="lg-regions" role="group" aria-label="Show one region">${REGION_IDS.map((r) => `<button data-region="${r}" aria-pressed="false" title="${REGIONS[r].name}"><span>${REGIONS[r].short}<b></b></span>${bar(0, REGIONS[r].color)}</button>`).join('')}</div><div class="lg-tabs" role="tablist">${TABS.map(([k, n], i) => `<button role="tab" data-tab="${k}"${i ? '' : ' data-nav-first'}>${n}<small></small></button>`).join('')}</div><div class="lg-list" role="tabpanel" data-scroll></div><footer></footer></div>`;
    e.querySelector('footer')!.append(navHint()); e.querySelector('.close')!.addEventListener('click', () => { this.onGesture(); this.toggle(false); }); e.addEventListener('pointerdown', (v) => { if (v.target === e) this.toggle(false); });
    e.addEventListener('click', (v) => { const b = (v.target as Element).closest<HTMLElement>('[data-tab], [data-region]'); if (!b) return; this.onGesture(); if (b.dataset.tab) this.tab = b.dataset.tab as Tab; else { const r = b.dataset.region as Region; this.only = this.only === r ? null : r; if (this.tab === 'deeds') this.tab = 'items'; } this.draw(); this.el.querySelector('.lg-list')!.scrollTop = 0; }); root.append(e);
  }
  /** Everything counted together. */
  get pct() { return share(this.log.found + this.log.reached + this.feats.finished, COLLECTIBLES.length + LANDMARKS.length + ACTIVITIES.length); }
  /** Only text and lists change; the buttons stay, so a controller never loses its place. */
  private draw() {
    const e = this.el, L = this.log, F = this.feats, me = this.who(), key = `${this.tab}|${this.only}|${L.version}|${F.version}|${me}`; if (key === this.drawn) return; this.drawn = key; const pct = this.pct, all = e.querySelector('.lg-total')!; e.querySelector('.lg-all b')!.textContent = `${pct}%`; e.querySelector('.lg-all span')!.textContent = `explored: ${L.found} of ${COLLECTIBLES.length} collectibles, ${L.reached} of ${LANDMARKS.length} landmarks, ${F.finished} of ${ACTIVITIES.length} activities`; all.innerHTML = bar(pct); all.setAttribute('aria-valuenow', String(pct));
    for (const b of e.querySelectorAll<HTMLElement>('[data-region]')) { const r = L.region(b.dataset.region as Region); b.querySelector('b')!.textContent = `${r.pct}%`; b.querySelector<HTMLElement>('s')!.style.width = `${r.pct}%`; b.setAttribute('aria-pressed', String(this.only === b.dataset.region)); b.setAttribute('aria-label', `${REGIONS[b.dataset.region as Region].name}, ${r.found} of ${r.total} found`); }
    const n: Record<Tab, string> = { items: `${L.found}/${COLLECTIBLES.length}`, places: `${L.reached}/${LANDMARKS.length}`, deeds: `${F.finished}/${ACTIVITIES.length}` }; for (const b of e.querySelectorAll<HTMLElement>('[data-tab]')) { const k = b.dataset.tab as Tab; b.setAttribute('aria-selected', String(k === this.tab)); b.querySelector('small')!.textContent = n[k]; }
    e.querySelector('.lg-list')!.innerHTML = this.tab === 'deeds' ? this.deeds(me) : this.finds(this.tab === 'items');
  }
  /** Found things say what they are; the rest say where to look. */
  private finds(items: boolean) {
    const shown = REGION_IDS.filter((r) => !this.only || r === this.only); return shown.map((r) => { const list = items ? COLLECTIBLES.filter((c) => c.region === r).map((c) => ({ c, icon: KIND[c.category], kind: CATEGORIES[c.category], color: c.color })) : LANDMARKS.filter((l) => l.region === r).map((c) => ({ c, icon: PEAK, kind: 'Landmark', color: REGIONS[r].color }));
      return `<section><h3><i style="background:${REGIONS[r].color}"></i>${REGIONS[r].name}</h3><ul>${list.map(({ c, icon, kind, color }) => { const got = this.log.has(c.id); return `<li class="${got ? 'on' : ''}" data-id="${c.id}"><i style="--c:${color}">${icon}</i><div><b>${got ? c.name : 'Undiscovered'}</b><small>${kind}</small><p>${got ? c.about : c.hint}</p></div></li>`; }).join('')}</ul></section>`; }).join('');
  }
  private deeds(me: FormId) {
    const F = this.feats; return [...ACTIVE_FORMS].sort((a, b) => Number(b === me) - Number(a === me)).map((f) => { const s = F.of(f); return `<section class="lg-who${f === me ? ' me' : ''}" data-form="${f}"><h3>${portrait(f)}<span>${this.nameOf(f)}${f === me ? '<em>You</em>' : ''}</span><b>${s.pct}%</b></h3>${bar(s.pct)}<ul>${activitiesOf(f).map((a) => { const r = F.runs(a); return `<li class="${r ? 'on' : ''}" data-id="${a.id}"><i style="--c:var(--sol)">${r ? TICK : ''}</i><div><b>${a.name}</b><small>${r > 1 ? `Finished ${r} times` : r ? 'Finished' : `${a.goal}${a.unit === 's' ? ' seconds' : ''} to go`}</small><p>${a.hint}</p></div></li>`; }).join('')}</ul></section>`; }).join('');
  }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; if (on) { this.drawn = ''; this.draw(); this.el.querySelector('.sheet-card')!.scrollTop = 0; this.el.querySelector('.lg-list')!.scrollTop = 0; } this.el.classList.toggle('on', on); this.onToggle(on); }
  refresh() { if (this.open) this.draw(); }
}
