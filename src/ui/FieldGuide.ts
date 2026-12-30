import './guide.css';
import { FORMS, type FormId } from '../core/forms';
import { factOf, type FieldNotes } from '../game/FieldNotes';
import { kitIcon } from './AbilityBar';
import { TROPHY } from './icons';
import { portrait, svg } from './glyphs';
import { kitOf, type Kit } from '../core/abilities';
import { lineOf } from '../animals/LifeStages';
import { foodLine } from '../core/foodChain';
import { perkLine, TOP, type Mastery, type Standing } from '../core/mastery';

const PASSIVE = svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="4.500"/>'), TICK = svg('<path d="m5 12.500 4.500 4.500L19 7"/>'), LOCK = svg('<rect x="6" y="11" width="12" height="8.500" rx="2"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>');
/** What you would have to do to earn each kind of note. */
const HOW: Record<string, string> = { be: 'Become this animal', ability: 'Use its ability', strike: 'Land a strike', dash: 'Dash', breach: 'Leap from the water', pod: 'Defend the pod with an orca', stalk: 'Pounce from a low stalk', 'echo-catch': 'Catch a moth by echo', pack: 'Hunt with the pack', dive: 'Dive and skim low', era: 'Visit its time', feed: 'Catch and eat something' };
const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = '') => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** A card for whichever species you are, or picked from your history: what it is, and why it is like that. */
export class FieldGuide {
  readonly el = el('section', 'fg'); open = false; species: FormId = 'dolphin'; private pinned = false; private form: FormId = 'dolphin'; private key = ''; private done = 0; onOpen = () => {}; onGesture = () => {}; onTrophies = () => {};
  constructor(private root: HTMLElement, private notes: FieldNotes, private nameOf: (f: FormId) => string, private mastery: Mastery) { this.el.id = 'field-guide'; this.el.setAttribute('role', 'complementary'); this.el.setAttribute('aria-label', 'Field guide'); root.append(this.el); }
  toggle() { if (this.open) this.hide(); else this.show(this.form); }
  show(f: FormId) { this.species = f; this.pinned = f !== this.form; this.open = true; this.notes.read(f); this.key = ''; this.root.classList.add('guiding'); this.el.classList.add('on'); this.onOpen(); this.draw(); this.el.scrollTop = 0; }
  hide() { this.open = false; this.root.classList.remove('guiding'); this.el.classList.remove('on'); }
  /** Follow the player from body to body unless they are reading about someone else. */
  frame(form: FormId) { const moved = form !== this.form; this.form = form; if (!this.open) return; if (moved && !this.pinned) { this.species = form; this.el.scrollTop = 0; } this.draw(); }
  /** Three abilities, the passive, and how well you know this animal. */
  private kit(f: FormId, k: Kit, M: Standing) {
    const box = el('div', 'fg-kit'), rank = el('div', 'fg-rank'), bar = el('i'), ul = el('ul'); box.dataset.fgMastery = String(M.rank); bar.style.setProperty('--k', M.k.toFixed(3)); rank.append(el('b', '', `Rank ${M.rank} of ${TOP}`), bar, el('em', '', M.next === null ? `${M.xp} XP, mastered` : `${M.xp} of ${M.next} XP`));
    const row = (icon: string, name: string, tag: string, does: string, cls = '') => { const li = el('li', cls), i = el('i'), d = el('div'), b = el('b', '', name); i.innerHTML = icon; b.append(el('small', '', tag)); d.append(b, el('span', '', does)); li.append(i, d); ul.append(li); };
    k.slots.forEach((s, i) => row(kitIcon(s.icon, f), s.name, ['Signature', `Tactical, ${s.cool} s`, `Ultimate, ${s.cool} s`][i], s.does)); row(PASSIVE, k.passive.name, 'Passive', k.passive.does, 'passive'); box.append(el('h3', '', 'Species mastery'), rank, el('p', '', perkLine(M.rank)), el('h3', '', 'Abilities'), ul); return box;
  }
  private draw() {
    const f = this.species, F = factOf(f), pages = this.notes.pages(f), done = pages.filter((p) => p.done).length, name = this.nameOf(f), kit = kitOf(f), M = this.mastery.of(f), key = `${f}|${kit ? M.xp : ''}|${name}|${done}|${F.habitat}|${F.why}`; if (key === this.key) return; const grew = this.key.startsWith(`${f}|`) && done > this.done; this.key = key; this.done = done; this.notes.read(f); const top = this.el.scrollTop; this.el.textContent = '';
    const head = el('header'), icon = el('i'), t = el('div'), h = el('h2', '', name), x = el('button', 'close', '×'); icon.innerHTML = portrait(f); h.dataset.fgSpecies = f; const era = el('p', 'fg-era', F.era); era.dataset.fgEra = F.era; x.setAttribute('aria-label', 'Close field guide'); x.addEventListener('click', () => { this.onGesture(); this.hide(); }); t.append(h, era); head.append(icon, t, x);
    const facts = el('dl', 'fg-facts'); for (const [k, v] of [['Habitat', F.habitat], ['Diet', F.diet]]) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); facts.append(d); }
    const stats = el('dl', 'fg-stats'); for (const [k, v] of F.stats) { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); stats.append(d); }
    const power = el('p', 'fg-power'); power.append(el('small', '', 'Evolution superpower'), el('b', '', F.power)); power.dataset.fgPower = F.power; const why = el('div', 'fg-why'); why.append(el('h3', '', 'Why it evolved this way'), el('p', '', F.why));
    const list = el('div', 'fg-notes'), nh = el('h3', '', 'Field notes'), n = el('em', '', `${done} of ${pages.length}`), bar = el('i'), ul = el('ul'); list.dataset.fgNotes = `${done}/${pages.length}`; nh.append(n); bar.style.setProperty('--k', String(done / Math.max(1, pages.length)));
    for (const p of pages) { const li = el('li', p.done ? 'on' : ''), g = el('i'), d = el('div'); g.innerHTML = p.done ? TICK : LOCK; d.append(el('b', '', p.done ? p.note.title : HOW[p.note.on]), el('span', '', p.done ? p.note.text : 'Do this to write the note')); li.dataset.note = p.note.on; li.append(g, d); ul.append(li); } list.append(nh, bar, ul); const cups = el('button', 'fg-cups'); cups.innerHTML = `${TROPHY}<span>Trophies and cosmetics</span>`; cups.addEventListener('click', () => { this.onGesture(); this.hide(); this.onTrophies(); }); list.append(cups); if (grew) list.classList.add('grew');
    const food = foodLine(f), web = el('p', 'fg-food', food ?? ''), line = lineOf(f), ages = el('div', 'fg-ages'); if (line) { ages.append(el('h3', '', 'Life stages'), el('p', '', line.intro)); const ol = el('ol'); for (const s of line.stages) { const li = el('li'), b = el('b', '', s.name); li.dataset.fgStage = s.id; b.append(el('small', '', s.size)); li.append(b, el('span', '', s.codex)); ol.append(li); } ages.append(ol); }
    this.el.append(head, power, ...(kit ? [this.kit(f, kit, M)] : []), facts, ...(food ? [web] : []), stats, why, ...(line ? [ages] : []), list); this.el.scrollTop = top; this.el.style.setProperty('--tall', FORMS[f].world);
  }
}
