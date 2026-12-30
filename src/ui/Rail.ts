import './rail.css';
import { ERAS, type EraId } from '../core/eras';
import { ALL_FORMS, FORMS, RUNGS, type FormId } from '../core/forms';
import { portrait, svg } from './glyphs';
import { glyph } from './xbox';

export const INFO = svg('<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500M12 7.500h.010"/>'), BOOK = svg('<path d="M4 5.500c3-1 5.500-.5 8 1.500 2.500-2 5-2.500 8-1.500V18c-3-1-5.500-.5-8 1.500C9.500 17.500 7 17 4 18zM12 7v12.500"/>');
const CHEVRON = svg('<path d="m14 7-5 5 5 5"/>'), PLUS = svg('<path d="M12 5v14M5 12h14"/>'), MINUS = svg('<path d="M5 12h14"/>'), DOWN = svg('<path d="m7 10 5 5 5-5"/>');
/** Below this, or under a thumb, the rail folds into one button and opens as a drawer. */
const ROOMY = { w: 769, h: 560 };
/** Names short enough for the slim rail. */
const SHORT: Partial<Record<FormId, string>> = { planet: 'Planet', whale: 'Whale', orca: 'Orca', shark: 'Shark', micro: 'Plankton', crab: 'Crab', fish: 'Fish', manta: 'Manta', turtle: 'Turtle', bird: 'Seabird', butterfly: 'Butterfly', dragonfly: 'Dragonfly', urchin: 'Urchin', 'sea-lion': 'Sea Lion', sardine: 'Sardine', human: 'Diver', jellyfish: 'Jelly' };

/**
 * One rail for every scale and every body, largest at the top. It holds the seven rungs of the ladder, everyone who lives in this time
 * and place, and everyone you have been. A slim list by default; H or the chevron widens it. On a phone it is a drawer.
 */
export class Rail {
  onPick = (_: FormId) => {}; /** Asked to read about one, or about whoever you are now. */ onGuide = (_: FormId | null) => {}; onRise = () => {}; onDive = () => {}; onGesture = () => {}; onOpen = () => {};
  readonly el = document.createElement('nav'); readonly pill = document.createElement('button'); private readonly shade = document.createElement('div'); private readonly list: HTMLElement; private readonly needle: HTMLElement; private readonly tab: HTMLElement; private readonly count: HTMLElement; private readonly head: HTMLElement; private readonly up: HTMLButtonElement; private readonly down: HTMLButtonElement;
  private readonly rows = new Map<FormId, HTMLElement>(); private order: FormId[] = []; private form: FormId | '' = ''; private key = ''; private notes = ''; private chain = ''; private at = ''; private tops: [log: number, y: number][] = []; private rect: DOMRect | null = null; private touch = false; private lived = 0;
  /** Desktop: put away until it is asked for, so the sea has the screen. */ tucked = true; private peekT = 0; /** Folded away behind a button. */ compact = false; /** Desktop: names and sizes for all. Phone: the drawer is out. */ open = false;

  constructor(private root: HTMLElement) {
    const e = this.el; e.id = 'scale-rail'; e.className = 'rail'; e.setAttribute('aria-label', 'Creatures and scales, largest first');
    e.innerHTML = `<header><button class="rail-step" data-k="rise" aria-label="Rise to a larger scale">${PLUS}<kbd data-pad="up">X</kbd></button><b class="rail-count" data-history-count="0"></b><button class="rail-wide" aria-label="Show more of the rail">${CHEVRON}</button></header><p class="rail-cyc" title="LB for the one above, RB for the one below">${glyph('LB')}<span>prev</span>${glyph('RB')}<span>next</span></p><div class="rail-list"><i class="rail-track"></i><i class="rail-needle"></i><ul></ul></div><footer><button class="rail-step" data-k="dive" aria-label="Dive to a smaller scale">${MINUS}<kbd data-pad="down">Z</kbd></button><button class="rail-guide" id="fg-btn" aria-controls="field-guide" aria-label="Field guide">${BOOK}<span>Guide</span><b data-fg-count></b></button></footer>`;
    this.pill.className = 'rail-pill'; this.pill.setAttribute('aria-controls', e.id); this.pill.innerHTML = `<i></i>${DOWN}`; this.shade.className = 'rail-shade'; root.append(this.shade, e);
    const q = <T extends HTMLElement>(s: string) => e.querySelector<T>(s)!, act = (b: HTMLElement, f: () => void) => b.addEventListener('click', () => { this.onGesture(); b.blur(); f(); }); this.list = q('.rail-list'); this.needle = q('.rail-needle'); this.tab = q('.rail-guide'); this.count = q('.rail-count'); this.head = q('.rail-wide'); this.up = q('[data-k="rise"]'); this.down = q('[data-k="dive"]');
    act(this.up, () => this.onRise()); act(this.down, () => this.onDive()); act(this.head, () => this.toggle()); act(this.pill, () => this.flip()); act(this.tab, () => { this.shut(); this.onGuide(null); }); this.shade.addEventListener('pointerdown', (ev) => { ev.preventDefault(); this.shut(); });
    new ResizeObserver(() => { this.rect = null; this.measure(); }).observe(e); addEventListener('resize', () => this.fit()); this.fit(true);
  }
  /** Where the desktop rail is, for anything that must stay out from under it; nothing while it is a drawer. */
  get box(): DOMRect | null { if (this.compact || this.tucked) return null; this.rect ??= this.el.getBoundingClientRect(); return this.rect.width ? this.rect : null; }

  /** H, or the button: out and away again. */
  flip() { if (this.compact) this.toggle(); else this.tuck(!this.tucked); }
  private tuck(on: boolean) { clearTimeout(this.peekT); this.peekT = 0; this.tucked = on; if (on && this.open) this.toggle(false); this.rect = null; this.root.classList.toggle('tucked', on && !this.compact); this.pill.setAttribute('aria-expanded', String(!on)); this.measure(); this.reveal(); }
  /** Show it for a moment, while somebody is going through it with the bumpers. */
  private peek() { if (this.compact || (!this.tucked && !this.peekT)) return; this.tuck(false); this.peekT = window.setTimeout(() => this.tuck(true), 3200); }
  /** The full list, or the slim one. */
  toggle(on = !this.open) { this.open = on; if (on && !this.compact && this.tucked) { this.tucked = false; this.root.classList.remove('tucked'); } this.rect = null; const c = this.root.classList; this.el.classList.toggle('open', on); c.toggle('wide', on && !this.compact); c.toggle('browsing', on && this.compact); this.pill.setAttribute('aria-expanded', String(on)); this.head.setAttribute('aria-expanded', String(on)); this.head.setAttribute('aria-label', this.compact ? 'Close' : on ? 'Show less of the rail' : 'Show more of the rail'); if (on && this.compact) this.onOpen(); this.measure(); this.reveal(); }
  /** Close the drawer; the rail stays as it is. */
  shut() { if (this.compact && this.open) this.toggle(false); }
  private fit(first = false) { const c = this.touch || innerWidth < ROOMY.w || innerHeight < ROOMY.h; this.rect = null; if (c === this.compact && !first) return; this.compact = c; /* changing from one to the other is not something to watch */ const s = this.el.style; s.transition = 'none'; this.root.classList.toggle('compact', c); this.root.classList.toggle('railed', !c); this.toggle(false); this.tuck(this.tucked); void this.el.offsetWidth; s.transition = ''; }
  /** Who is one step up (-1) or down (1) the rail from here, or null at the end of it. */
  next(from: FormId, d: 1 | -1): FormId | null { const i = this.order.indexOf(from); return i < 0 ? null : this.order[i + d] ?? null; }
  /** Mark the one about to be chosen, or nobody. */
  aim(f: FormId | null) { if (f === this.aimed) return; if (this.aimed) this.rows.get(this.aimed)?.firstElementChild!.classList.remove('aimed'); this.aimed = f; if (f) { this.peek(); this.rows.get(f)?.firstElementChild!.classList.add('aimed'); this.reveal(f); } }
  private aimed: FormId | null = null;
  private reveal(f: FormId | '' = this.form) { const r = f && this.rows.get(f); if (!r) return; const L = this.list, y = r.offsetTop; if (y < L.scrollTop + 8 || y + r.offsetHeight > L.scrollTop + L.clientHeight - 8) L.scrollTop = y - L.clientHeight / 2; }
  private measure() { this.tops = this.order.map((f) => { const r = this.rows.get(f)!; return [Math.log10(FORMS[f].metres), r.offsetTop + r.offsetHeight / 2]; }); this.at = ''; }

  /** Called every frame; touches the page only when something changed. */
  frame(s: { form: FormId; era: EraId; lived: readonly FormId[]; chain: readonly string[]; log: number; touch: boolean; busy: boolean; nameOf(f: FormId): string }) {
    if (s.touch !== this.touch) { this.touch = s.touch; this.fit(); } const F = FORMS[s.form], home = ERAS[s.era].forms, set = ALL_FORMS.filter((f) => (RUNGS as string[]).includes(f) || home.includes(f) || s.lived.includes(f) || f === s.form), key = `${s.lived.length}|${set.map((f) => s.nameOf(f) + FORMS[f].metres).join('|')}`;
    if (key !== this.key) this.build(set, s.lived, s.nameOf, this.key !== '' && s.lived.length > this.lived); const moved = s.form !== this.form;
    if (moved || key !== this.key) { this.form = s.form; this.pill.firstElementChild!.innerHTML = portrait(s.form); this.pill.setAttribute('aria-label', `Creatures and scales. You are ${s.nameOf(s.form)}`); for (const [f, r] of this.rows) { const on = f === s.form, b = r.firstElementChild as HTMLElement; b.dataset.active = String(on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); } this.measure(); this.reveal(); this.up.disabled = !F.out; this.down.disabled = !F.in; } this.key = key; this.lived = s.lived.length;
    const chain = s.chain.join(); if (chain !== this.chain) { this.chain = chain; for (const [f, r] of this.rows) r.classList.toggle('rang', s.chain.includes(f)); }
    const y = (moved || s.busy || !this.tops.length ? this.y(s.log) : this.mid(s.form)).toFixed(1); if (y !== this.at) { this.at = y; this.needle.style.transform = `translateY(${y}px)`; this.list.style.setProperty('--y', `${y}px`); }
  }
  private mid(f: FormId) { return this.tops[this.order.indexOf(f)]?.[1] ?? 0; }
  /** Where a size falls between the rows, on a logarithmic scale. */
  private y(l: number) { const T = this.tops; if (!T.length) return 0; if (l >= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (l >= T[i][0]) { const [a, p] = T[i - 1], [b, q] = T[i]; return a === b ? q : p + ((a - l) / (a - b)) * (q - p); } return T[T.length - 1][1]; }
  private build(set: FormId[], lived: readonly FormId[], nameOf: (f: FormId) => string, grew: boolean) {
    const ul = this.list.querySelector('ul')!; this.order = set.sort((a, b) => FORMS[b].metres - FORMS[a].metres); for (const [f, r] of this.rows) if (!set.includes(f)) { r.remove(); this.rows.delete(f); }
    for (const f of this.order) { let r = this.rows.get(f); const was = r?.classList.contains('lived'), F = FORMS[f], name = nameOf(f); if (!r) { r = this.row(f); this.rows.set(f, r); } r.querySelector('span')!.textContent = name; r.querySelector('em')!.textContent = SHORT[f] ?? name; r.querySelector('small')!.textContent = F.scale.replace(' wingspan', ''); const on = lived.includes(f); r.classList.toggle('lived', on); r.classList.toggle('new', grew && on && !was); (r.firstElementChild as HTMLElement).title = `${name}, ${F.scale}${on ? '' : '. Not yet lived'}`; ul.append(r); }
    this.count.dataset.historyCount = String(lived.length); this.count.textContent = `${lived.length}/${ALL_FORMS.length}`; this.count.title = `${lived.length} of ${ALL_FORMS.length} forms lived`; this.measure();
  }
  /** Notes written for whoever you are now, and whether there is a new one to read. */
  guide(done: number, of: number, fresh: boolean) { const k = `${done}/${of}${fresh}`; if (k === this.notes) return; this.notes = k; this.tab.querySelector('b')!.textContent = `${done}/${of}`; this.tab.title = `Field guide: ${done} of ${of} notes`; this.tab.classList.toggle('fresh', fresh); this.pill.classList.toggle('fresh', fresh); }
  private row(f: FormId) {
    const li = document.createElement('li'), b = document.createElement('button'), i = document.createElement('button'), n = RUNGS.indexOf(f as (typeof RUNGS)[number]); b.className = 'rail-item'; b.dataset.form = f; b.dataset.active = 'false'; b.innerHTML = `<i>${portrait(f)}</i><div><em></em><span></span><small></small></div>${n < 0 ? '' : `<kbd>${n + 1}</kbd>`}`; b.addEventListener('click', () => { this.onGesture(); b.blur(); this.shut(); this.onPick(f); });
    i.className = 'rail-info'; i.dataset.info = f; i.innerHTML = INFO; i.setAttribute('aria-label', `Field guide: ${FORMS[f].name}`); i.addEventListener('click', () => { this.onGesture(); i.blur(); this.shut(); this.onGuide(f); }); li.append(b, i); return li;
  }
}
