import './animals.css';
import { COLOURS, PATTERNS, type CamoInput, type CamoState } from '../animals/OctopusCamo';
import type { LifeStageState } from '../animals/LifeStages';
import { svg } from './glyphs';

export const PAW = svg('<ellipse cx="6" cy="11" rx="1.900" ry="2.500"/><ellipse cx="10" cy="6.500" rx="1.900" ry="2.600"/><ellipse cx="14.500" cy="6.500" rx="1.900" ry="2.600"/><ellipse cx="18.300" cy="11" rx="1.900" ry="2.500"/><path d="M12.200 11.500c-3 0-5.700 3.300-5.700 5.800 0 2 1.700 2.700 3.200 2.400 1.700-.4 3.300-.4 5 0 1.500.3 3.200-.4 3.200-2.400 0-2.500-2.700-5.800-5.700-5.800z"/>');
const EYE_OFF = svg('<path d="M3 13c3.500-6 14.500-6 18 0-3.500 6-14.500 6-18 0z"/><circle cx="12" cy="13" r="2.600"/><path d="M6 5.500l1.500 2M12 4v2.500M18 5.500l-1.500 2"/>'), DROP = svg('<path d="M12 3.500c4 5 6 7.800 6 11a6 6 0 0 1-12 0c0-3.200 2-6 6-11z"/><path d="M9 15a3 3 0 0 0 3 3"/>');
const BUMPS = svg('<path d="M3 17h18M4 17l2.500-6 2.500 6M9.500 17l2.500-9 2.500 9M15 17l2.500-6 2.500 6"/>');

export interface AnimalFrame { breath: { level: number; rising: boolean } | null; life: LifeStageState | null; camo: CamoState | null; busy: boolean; touch: boolean; /** A sheet is up. */ quiet: boolean; pad: boolean }

/** What the newer animals put on the screen: a diver's air, how far a young one has grown, the octopus's paintbox, and the way to be someone else. */
export class AnimalHud {
  readonly switcher = document.createElement('button'); readonly panel = document.createElement('section'); open = false; onSwitch = () => {}; onCamo = (_: CamoInput) => {}; onToggle = (_: boolean) => {}; onGesture = () => {};
  private readonly air = document.createElement('p'); private readonly grow = document.createElement('p'); readonly chip = document.createElement('button'); private readonly banner = document.createElement('div'); private last = ''; private timer = 0;
  constructor(private readonly root: HTMLElement) {
    const id = root.querySelector('.id')!, tr = root.querySelector('.tr')!; this.air.className = 'meter an-air'; this.air.innerHTML = `<span>Air</span><i role="progressbar" aria-label="Air left" aria-valuemin="0" aria-valuemax="100"><u></u></i><b></b>`; this.grow.className = 'meter an-grow'; this.grow.innerHTML = `<span></span><i role="progressbar" aria-label="Growth" aria-valuemin="0" aria-valuemax="100"><u></u></i><b></b>`; id.append(this.air, this.grow);
    const s = this.switcher; s.id = 'animal-btn'; s.className = 'an-btn'; s.setAttribute('aria-label', 'Animals'); s.setAttribute('aria-haspopup', 'dialog'); s.title = 'Be another animal ( / )'; s.innerHTML = `${PAW}<span>Animals</span>`; tr.prepend(s);
    const c = this.chip; c.id = 'camo-btn'; c.className = 'an-chip'; c.setAttribute('aria-expanded', 'false'); c.setAttribute('aria-controls', 'camo-picker'); c.title = 'Camouflage (8)'; c.innerHTML = `${EYE_OFF}<span>Camouflage</span><b></b>`;
    const p = this.panel; p.id = 'camo-picker'; p.className = 'camo'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Camouflage');
    p.innerHTML = `<header><h2>Camouflage</h2><div class="camo-match" role="progressbar" aria-label="How well you match" aria-valuemin="0" aria-valuemax="100"><i><u></u></i><b></b></div><button class="close" aria-label="Close camouflage">×</button></header>
      <button class="camo-auto" data-camo-auto data-nav-first>${DROP}<span><b>Match surroundings</b><small></small></span></button>
      <div class="camo-hues" role="group" aria-label="Colour">${COLOURS.map((k) => `<button data-camo-color="${k.id}" aria-label="${k.name}" title="${k.name}" style="--hue:${k.chip}"></button>`).join('')}</div>
      <div class="camo-pats" role="group" aria-label="Pattern">${PATTERNS.map(([k, n]) => `<button data-camo-pattern="${k}"><i class="pt-${k}"></i>${n}</button>`).join('')}</div>
      <div class="camo-skin" role="group" aria-label="Skin"><button data-camo-skin="smooth">Smooth</button><button data-camo-skin="bumpy">${BUMPS}Papillae</button></div>`;
    this.banner.className = 'morph'; this.banner.setAttribute('role', 'status'); root.append(p, this.banner);
    const press = (b: HTMLElement, f: () => void) => b.addEventListener('click', () => { this.onGesture(); f(); }); for (const b of [s, c]) b.addEventListener('pointerdown', (e) => e.stopPropagation()); press(s, () => { s.blur(); this.onSwitch(); }); press(c, () => { c.blur(); this.toggle(); }); press(p.querySelector('.close')!, () => this.toggle(false)); press(p.querySelector('[data-camo-auto]')!, () => this.onCamo({ sample: true }));
    for (const b of p.querySelectorAll<HTMLElement>('[data-camo-color]')) press(b, () => this.onCamo({ color: b.dataset.camoColor })); for (const b of p.querySelectorAll<HTMLElement>('[data-camo-pattern]')) press(b, () => this.onCamo({ pattern: b.dataset.camoPattern })); for (const b of p.querySelectorAll<HTMLElement>('[data-camo-skin]')) press(b, () => this.onCamo({ papillae: b.dataset.camoSkin === 'bumpy' }));
  }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; this.panel.classList.toggle('on', on); this.root.classList.toggle('painting', on); this.chip.setAttribute('aria-expanded', String(on)); this.onToggle(on); }
  frame(f: AnimalFrame) {
    if (this.open && (!f.camo || f.busy)) this.toggle(false); const pct = (v: number) => Math.round(v * 100), key = `${f.breath ? pct(f.breath.level) + String(f.breath.rising) : ''}|${f.life ? f.life.stageId + pct(f.life.progress) : ''}|${f.camo ? [f.camo.active, f.camo.auto, f.camo.ground, f.camo.color, f.camo.pattern, f.camo.bumpy, pct(f.camo.match)] : ''}|${f.busy}`; if (key === this.last) return; this.last = key;
    const bar = (e: HTMLElement, v: number, text: string) => { e.style.setProperty('--c', v.toFixed(3)); e.querySelector('[role=progressbar]')!.setAttribute('aria-valuenow', String(pct(v))); e.querySelector(':scope > b')!.textContent = text; };
    const B = f.breath, L = f.life, C = f.camo; this.air.classList.toggle('on', !!B); if (B) { bar(this.air, B.level, B.rising ? 'Surfacing' : `${pct(B.level)}%`); this.air.classList.toggle('low', B.level < 0.3); }
    const young = !!L && !L.complete; this.grow.classList.toggle('on', young); if (L && young) { bar(this.grow, L.progress, `${L.stageIndex + 1} of ${L.stageCount}`); this.grow.firstElementChild!.textContent = 'Growth'; }
    this.root.classList.toggle('an-more', !!B || young); this.chip.classList.toggle('on', !!C && !f.busy); if (!C) return; const m = pct(C.match); this.chip.classList.toggle('worn', C.active); this.chip.querySelector('b')!.textContent = C.active ? `${m}%` : ''; const p = this.panel, q = (s: string) => p.querySelector<HTMLElement>(s)!; const gauge = q('.camo-match'); gauge.style.setProperty('--c', C.match.toFixed(3)); gauge.setAttribute('aria-valuenow', String(m)); gauge.querySelector('b')!.textContent = `${m}% hidden`; q('.camo-auto small').textContent = C.auto ? `Copying: ${C.ground.toLowerCase()}` : `Beneath you: ${C.ground.toLowerCase()}`; q('.camo-auto').setAttribute('aria-pressed', String(C.auto));
    for (const b of p.querySelectorAll<HTMLElement>('[data-camo-color]')) b.setAttribute('aria-pressed', String(C.active && C.color === b.dataset.camoColor)); for (const b of p.querySelectorAll<HTMLElement>('[data-camo-pattern]')) b.setAttribute('aria-pressed', String(C.active && C.pattern === b.dataset.camoPattern)); for (const b of p.querySelectorAll<HTMLElement>('[data-camo-skin]')) b.setAttribute('aria-pressed', String(C.active && C.bumpy === (b.dataset.camoSkin === 'bumpy')));
  }
  /** A new body, announced. */
  metamorphosis(name: string, line: string, n: number, of: number, blurb = '') { const b = this.banner; b.innerHTML = `<small></small><b></b><p></p><i>${Array.from({ length: of }, (_, i) => `<u class="${i < n ? 'on' : ''}"></u>`).join('')}</i>`; b.querySelector('small')!.textContent = `${line} metamorphosis`; b.querySelector('b')!.textContent = name; b.querySelector('p')!.textContent = blurb; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); clearTimeout(this.timer); this.timer = window.setTimeout(() => b.classList.remove('on'), 3400); }
}
