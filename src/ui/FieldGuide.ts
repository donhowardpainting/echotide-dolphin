import './guide.css';
import { FORMS, type FormId } from '../core/forms';
import { factOf, type FieldNotes } from '../game/FieldNotes';
import { portrait, svg } from './glyphs';

const TICK = svg('<path d="m5 12.500 4.500 4.500L19 7"/>'), LOCK = svg('<rect x="6" y="11" width="12" height="8.500" rx="2"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>');
/** What you would have to do to earn each kind of note. */
const HOW: Record<string, string> = { be: 'Become this animal', ability: 'Use its ability', strike: 'Land a strike', dash: 'Dash', breach: 'Leap from the water', pod: 'Defend the pod with an orca', stalk: 'Pounce from a low stalk', 'echo-catch': 'Catch a moth by echo', pack: 'Hunt with the pack', dive: 'Dive and skim low', era: 'Visit its time', feed: 'Catch and eat something' };
const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** A card for whichever species you are, or picked from your history: what it is, and why it is like that. */
export class FieldGuide {
  readonly el = el('section', 'fg'); open = false; species: FormId = 'dolphin'; private pinned = false; private form: FormId = 'dolphin'; private key = ''; onOpen = () => {}; onGesture = () => {};
  constructor(private root: HTMLElement, private notes: FieldNotes, private nameOf: (f: FormId) => string) { this.el.id = 'field-guide'; this.el.setAttribute('role', 'complementary'); this.el.setAttribute('aria-label', 'Field guide'); root.append(this.el); }
  toggle() { if (this.open) this.hide(); else this.show(this.form); }
  show(f: FormId) { this.species = f; this.pinned = f !== this.form; this.open = true; this.notes.read(f); this.key = ''; this.root.classList.add('guiding'); this.el.classList.add('on'); this.onOpen(); this.draw(); this.el.scrollTop = 0; }
  hide() { this.open = false; this.root.classList.remove('guiding'); this.el.classList.remove('on'); }
  /** Follow the player from body to body unless they are reading about someone else. */
  frame(form: FormId) { const moved = form !== this.form; this.form = form; if (!this.open) return; if (moved && !this.pinned) { this.species = form; this.el.scrollTop = 0; } this.draw(); }
  private draw() {
    const f = this.species, F = factOf(f), pages = this.notes.pages(f), done = pages.filter((p) => p.done).length, name = this.nameOf(f), key = `${f}|${name}|${done}|${F.habitat}|${F.why}`; if (key === this.key) return; const grew = this.key.startsWith(`${f}|`); this.key = key; this.notes.read(f); const top = this.el.scrollTop; this.el.textContent = '';
    const head = el('header'), icon = el('i'), t = el('div'), h = el('h2', '', name), x = el('button', 'close', '×'); icon.innerHTML = portrait(f); h.dataset.fgSpecies = f; const era = el('p', 'fg-era', F.era); era.dataset.fgEra = F.era; x.setAttribute('aria-label', 'Close field guide'); x.addEventListener('click', () => { this.onGesture(); this.hide(); }); t.append(h, era); head.append(icon, t, x);
    const facts = el('dl', 'fg-facts'); for (const [k, v] of [['Habitat', F.habitat], ['Diet', F.diet]]) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); facts.append(d); }
    const stats = el('dl', 'fg-stats'); for (const [k, v] of F.stats) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); stats.append(d); }
    const power = el('p', 'fg-power'); power.append(el('small', '', 'Evolution superpower'), el('b', '', F.power)); power.dataset.fgPower = F.power; const why = el('div', 'fg-why'); why.append(el('h3', '', 'Why it evolved this way'), el('p', '', F.why));
    const list = el('div', 'fg-notes'), nh = el('h3', '', 'Field notes'), n = el('em', '', `${done} of ${pages.length}`), bar = el('i'), ul = el('ul'); list.dataset.fgNotes = `${done}/${pages.length}`; nh.append(n); bar.style.setProperty('--k', String(done / Math.max(1, pages.length)));
    for (const p of pages) { const li = el('li', p.done ? 'on' : ''), g = el('i'), d = el('div'); g.innerHTML = p.done ? TICK : LOCK; d.append(el('b', '', p.done ? p.note.title : HOW[p.note.on]), el('span', '', p.done ? p.note.text : 'Do this to write the note')); li.dataset.note = p.note.on; li.append(g, d); ul.append(li); } list.append(nh, bar, ul); if (grew) list.classList.add('grew');
    this.el.append(head, power, facts, stats, why, list); this.el.scrollTop = top; this.el.style.setProperty('--tall', FORMS[f].world);
  }
}
