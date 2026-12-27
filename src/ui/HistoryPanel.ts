import './history.css';
import { ALL_FORMS, FORMS, type FormId } from '../core/forms';
import { portrait, svg } from './glyphs';

export const INFO = svg('<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5.500M12 7.500h.010"/>'), BOOK = svg('<path d="M4 5.500c3-1 5.500-.5 8 1.500 2.500-2 5-2.500 8-1.500V18c-3-1-5.500-.5-8 1.500C9.500 17.500 7 17 4 18zM12 7v12.500"/>');
const CHEVRON = svg('<path d="m7 10 5 5 5-5"/>');
/** Below this the rail has no room beside the ladder and becomes a pill that opens a drawer. */
const ROOMY = { w: 1000, h: 600 };

/**
 * Everyone you have been. A rail beside the scale ladder on a desktop; on a phone, or in a small window, a pill showing who you
 * are now that opens into a drawer. Newest discoveries are on top, and any entry can be tapped to be that creature again.
 */
export class HistoryPanel {
  onPick = (_: FormId) => {}; /** Asked to read about one, or about whoever you are now. */ onGuide = (_: FormId | null) => {}; onGesture = () => {}; onOpen = () => {};
  private readonly el = document.createElement('section'); private readonly head: HTMLButtonElement; private readonly icon: HTMLElement; private readonly title: HTMLElement; private readonly count: HTMLElement; private readonly bar: HTMLElement; private readonly list: HTMLElement; private readonly tab: HTMLElement; private notes = '';
  private readonly rows = new Map<FormId, HTMLButtonElement>(); private form: FormId | '' = ''; private compact = false; private open = true; private touch = false; private names = ''; private rect: DOMRect | null = null;

  constructor(private root: HTMLElement) {
    const e = this.el; e.id = 'creature-history'; e.className = 'ch'; e.setAttribute('aria-label', 'Creature history');
    e.innerHTML = `<button class="ch-head" aria-controls="ch-list"><i class="ch-icon"></i><span class="ch-title"></span><b class="ch-count" data-history-count="0"></b><i class="ch-chev">${CHEVRON}</i></button><p class="ch-bar"><i></i></p><ul class="ch-list" id="ch-list"></ul><button class="fg-tab" id="fg-btn" aria-controls="field-guide">${BOOK}<span>Field Guide</span><b data-fg-count></b></button>`; root.append(e);
    const q = <T extends HTMLElement>(s: string) => e.querySelector<T>(s)!; this.head = q('.ch-head'); this.icon = q('.ch-icon'); this.title = q('.ch-title'); this.count = q('.ch-count'); this.bar = q('.ch-bar i'); this.list = q('.ch-list'); this.tab = q('.fg-tab'); this.tab.addEventListener('click', () => { this.onGesture(); this.tab.blur(); this.shut(); this.onGuide(null); });
    this.head.addEventListener('click', () => { this.onGesture(); this.head.blur(); this.toggle(); }); new ResizeObserver(() => (this.rect = null)).observe(e); addEventListener('resize', () => this.fit()); this.fit(true);
  }

  /** Where the rail or pill is, in pixels, for anything that must stay out from under it. */
  get box(): { left: number; top: number; bottom: number } | null { this.rect ??= this.el.getBoundingClientRect(); return this.rect.width && !(this.compact && this.open) ? this.rect : null; }
  /** The same, but only for the full desktop rail. */
  get rail() { return this.compact ? null : this.box; }

  toggle(on = !this.open) { this.open = on; this.rect = null; this.el.classList.toggle('open', on); this.head.setAttribute('aria-expanded', String(on)); this.root.classList.toggle('browsing', on && this.compact); this.heading(); if (on) { if (this.compact) this.onOpen(); this.reveal(); } }
  /** Close the drawer; the rail stays where it is. */
  shut() { if (this.compact) this.toggle(false); }

  private fit(first = false) {
    const c = this.touch || innerWidth < ROOMY.w || innerHeight < ROOMY.h; this.rect = null; if (c === this.compact && !first) return; this.compact = c; this.el.classList.toggle('compact', c); this.root.classList.toggle('railed', !c); this.toggle(!c);
  }
  private heading() { const now = this.form && this.compact && !this.open; this.title.textContent = now ? this.rows.get(this.form as FormId)?.dataset.name ?? '' : 'Creature history'; }
  private reveal() { const r = this.form && this.rows.get(this.form); if (r) this.list.scrollTo({ top: Math.max(0, (r.parentElement as HTMLElement).offsetTop - 44) }); }

  /** Called every frame; touches the page only when something changed. */
  frame(forms: readonly FormId[], form: FormId, touch: boolean, nameOf: (f: FormId) => string) {
    if (touch !== this.touch) { this.touch = touch; this.fit(); }
    const names = forms.map(nameOf).join('|'), listed = names !== this.names, moved = form !== this.form; if (!listed && !moved) return;
    if (listed) {
      const fresh = this.names !== '' && forms.length > this.rows.size; this.names = names; if (forms.length < this.rows.size) { this.rows.clear(); this.list.textContent = ''; }
      for (const f of forms) { let b = this.rows.get(f); if (!b) { b = this.row(f, fresh); this.rows.set(f, b); } const n = nameOf(f); if (b.dataset.name !== n) { b.dataset.name = n; b.querySelector('.ch-name')!.textContent = n; } }
      this.count.dataset.historyCount = String(forms.length); this.count.textContent = `${forms.length} / ${ALL_FORMS.length}`; this.count.title = `${forms.length} of ${ALL_FORMS.length} species inhabited`; this.bar.style.transform = `scaleX(${(forms.length / ALL_FORMS.length).toFixed(3)})`; if (fresh) this.flash();
    }
    if (moved || listed) {
      this.form = form; this.icon.innerHTML = portrait(form); for (const [f, b] of this.rows) { const on = f === form; b.dataset.active = String(on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); } this.heading(); this.reveal(); this.rect = null;
    }
  }
  /** Notes written for whoever you are now, and whether there is a new one to read. */
  guide(done: number, of: number, fresh: boolean) { const k = `${done}/${of}${fresh}`; if (k === this.notes) return; this.notes = k; this.tab.querySelector('b')!.textContent = `${done} of ${of} notes`; this.tab.classList.toggle('fresh', fresh); }
  private row(f: FormId, fresh: boolean) {
    const li = document.createElement('li'), b = document.createElement('button'), F = FORMS[f]; b.className = `ch-item${fresh ? ' new' : ''}`; b.dataset.form = f; b.dataset.active = 'false'; b.title = `${F.scale}. ${F.ability}`;
    b.innerHTML = `<i>${portrait(f)}</i><span class="ch-name"></span><small>${F.scale.replace(' wingspan', '')}</small>`; b.addEventListener('click', () => { this.onGesture(); b.blur(); this.shut(); this.onPick(f); }); const i = document.createElement('button'); i.className = 'ch-info'; i.dataset.info = f; i.innerHTML = INFO; i.setAttribute('aria-label', `Field guide: ${F.name}`); i.addEventListener('click', () => { this.onGesture(); i.blur(); this.shut(); this.onGuide(f); }); li.append(b, i); this.list.prepend(li); return b;
  }
  private flash() { this.el.classList.remove('flash'); void this.el.offsetWidth; this.el.classList.add('flash'); }
}
