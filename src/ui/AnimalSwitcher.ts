import './animals.css';
import { LINES, LINE_IDS, type StageId } from '../animals/LifeStages';
import { ALL_FORMS, FORMS, isEraWorld, type FormId } from '../core/forms';
import { portrait } from './glyphs';
import { PAW } from './AnimalHud';
import { navHint } from './xbox';
import { MICROBES, type MicrobeId } from '../microbe/forms';
import { MICROBE_ICON } from '../microbe/MicrobeHUD';
import type { MicrobeLog } from '../microbe/MicrobeLog';

/** Where each animal is looked for. Anyone not named here is with the scales. */
const GROUPS: [string, FormId[]][] = [
  ['Shore, land and air', ['human', 'sea-lion', 'chicken', 'frog', 'bird', 'butterfly', 'dragonfly']],
  ['Reef and seabed', ['crab', 'octopus', 'turtle', 'urchin', 'fish', 'sardine', 'jellyfish', 'squid']],
  ['Open water', ['dolphin', 'orca', 'whale', 'shark', 'manta', 'giant-squid']],
];
export interface SwitcherNow { form: FormId; stage: StageId | null; nameOf(f: FormId): string; lived: ReadonlySet<FormId> }

/** Every animal there is to be, on one sheet, and the four lives that can be begun from the beginning. */
export class AnimalSwitcher {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onGesture = () => {}; onPick = (_: FormId) => {}; onYoung = (_: string) => {}; onMicrobe = (_: MicrobeId) => {}; /** Which microbes are unlocked. */ germs: MicrobeLog | null = null; now: () => SwitcherNow = () => ({ form: 'dolphin', stage: null, nameOf: (f) => FORMS[f].name, lived: new Set() });
  constructor(root: HTMLElement) {
    const e = this.el; e.id = 'animal-switcher'; e.className = 'sheet animals'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Animals');
    const eras = ALL_FORMS.filter((f) => isEraWorld(FORMS[f].world)), card = (f: FormId) => `<button class="an-card" data-animal="${f}">${portrait(f)}<span><b>${FORMS[f].name}</b><small>${FORMS[f].scale}</small></span></button>`;
    e.innerHTML = `<div class="sheet-card"><header>${PAW}<h2>Animals</h2><p class="an-who"></p><button class="close" aria-label="Close animals">×</button></header>
      <h3>Start as an early life stage</h3><div class="an-lines">${LINE_IDS.map((id) => { const L = LINES[id]; return `<button class="an-line" data-young="${id}">${portrait(L.form)}<span><b>Start as ${L.stages[0].name.replace(/ \(.*/, '')}</b><small>${L.stages.map((s) => `<i data-stage="${s.id}">${s.name.replace(/ \(.*/, '').replace('Chesapeake ', '').replace('Turtle Hatchling', 'Hatchling').replace(/^Juvenile .*/, 'Juvenile')}</i>`).join(' → ')}</small></span></button>`; }).join('')}</div>
      <h3>Go inside an animal as a microbe</h3><div class="an-lines">${MICROBES.map((m) => `<button class="an-line" data-microbe="${m.id}" style="--c:${m.color}">${MICROBE_ICON[m.id]}<span><b>${m.name}</b><small></small></span></button>`).join('')}</div>
      ${[...GROUPS, ['Other eras', eras] as [string, FormId[]]].map(([t, l]) => `<h3>${t}</h3><div class="an-grid">${l.map(card).join('')}</div>`).join('')}</div>`;
    e.querySelector('.sheet-card')!.append(navHint()); const shut = () => { this.onGesture(); this.toggle(false); }; e.querySelector('.close')!.addEventListener('click', shut); e.addEventListener('pointerdown', (v) => { if (v.target === e) shut(); });
    for (const b of e.querySelectorAll<HTMLElement>('[data-animal]')) b.addEventListener('click', () => { this.onGesture(); this.onPick(b.dataset.animal as FormId); }); for (const b of e.querySelectorAll<HTMLElement>('[data-young]')) b.addEventListener('click', () => { this.onGesture(); this.onYoung(b.dataset.young!); }); for (const b of e.querySelectorAll<HTMLElement>('[data-microbe]')) b.addEventListener('click', () => { this.onGesture(); const id = b.dataset.microbe as MicrobeId; if (this.germs?.has(id)) this.onMicrobe(id); }); root.append(e);
  }
  toggle(on = !this.open) {
    if (on === this.open) return; this.open = on; if (on) this.draw(); this.el.classList.toggle('on', on); this.onToggle(on); if (on) { this.el.querySelector('.sheet-card')!.scrollTop = 0; this.el.querySelector<HTMLElement>('[data-nav-first]')?.focus({ preventScroll: true }); }
  }
  private draw() {
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-microbe]')) { const m = MICROBES.find((k) => k.id === b.dataset.microbe)!, has = !!this.germs?.has(m.id); b.classList.toggle('locked', !has); b.setAttribute('aria-disabled', String(!has)); b.querySelector('small')!.textContent = has ? m.kind : `To unlock: ${m.how.toLowerCase()}`; }
    const N = this.now(), count = ALL_FORMS.filter((f) => N.lived.has(f)).length; this.el.querySelector('.an-who')!.textContent = `${count} of ${ALL_FORMS.length} lived`; this.el.querySelectorAll('[data-nav-first]').forEach((b) => b.removeAttribute('data-nav-first')); (this.el.querySelector('[data-young]') as HTMLElement).setAttribute('data-nav-first', '');
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-animal]')) { const f = b.dataset.animal as FormId, me = f === N.form; b.querySelector('b')!.textContent = N.nameOf(f); b.classList.toggle('now', me); b.classList.toggle('lived', N.lived.has(f)); if (me) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
    for (const i of this.el.querySelectorAll<HTMLElement>('[data-stage]')) i.classList.toggle('now', i.dataset.stage === N.stage);
  }
}
