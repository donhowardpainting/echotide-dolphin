import { svg } from './glyphs';
import { CAMERA } from './icons';
import { glyph } from './xbox';

const EYE = svg('<path d="M3 12c4-6 14-6 18 0-4 6-14 6-18 0z"/><circle cx="12" cy="12" r="2.500"/><path d="m4 20 16-16"/>');

/** Photo Mode's one strip of controls, and the clear stage above it that takes the drags. */
export class PhotoBar {
  readonly el = document.createElement('section'); readonly stage = document.createElement('div'); onFilter = (_: number) => {}; onHide = () => {}; onSnap = () => {}; onExit = () => {};
  private readonly chips: HTMLButtonElement[]; private readonly note: HTMLElement; private readonly blink: HTMLElement; private timer = 0;
  constructor(root: HTMLElement, names: string[]) {
    const e = this.el; e.id = 'photo-mode'; e.className = 'photo'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'Photo Mode'); this.stage.className = 'photo-stage';
    e.innerHTML = `<i class="photo-blink"></i><p class="photo-note" role="status"></p><div class="photo-bar"><div class="photo-looks" role="radiogroup" aria-label="Filter">${names.map((n, i) => `<button role="radio" aria-checked="${!i}" data-look="${i}"><kbd>${i + 1}</kbd>${n}</button>`).join('')}</div><div class="photo-acts"><button data-do="hide">${EYE}<span>Hide UI</span><kbd data-xk="Y">H</kbd></button><button class="snap" data-do="snap">${CAMERA}<span>Snap</span><kbd data-xk="X">Space</kbd></button><button data-do="exit"><span>Exit</span><kbd data-xk="B">Esc</kbd></button></div><p class="photo-help"><span class="k">Drag or WASD to orbit, scroll or Q E to zoom</span><span class="x">${glyph('LS')}${glyph('RS')} orbit ${glyph('LT')}${glyph('RT')} zoom ${glyph('LB')}${glyph('RB')} filter ${glyph('X')} snap ${glyph('Y')} hide ${glyph('B')} exit</span><span class="t">Drag to orbit, pinch to zoom</span></p></div>`;
    e.prepend(this.stage); this.chips = [...e.querySelectorAll<HTMLButtonElement>('[data-look]')]; this.note = e.querySelector('.photo-note')!; this.blink = e.querySelector('.photo-blink')!;
    this.chips.forEach((b, i) => b.addEventListener('click', () => { b.blur(); this.onFilter(i); })); const on = (k: string, f: () => void) => { const b = e.querySelector<HTMLElement>(`[data-do=${k}]`)!; b.addEventListener('click', () => { b.blur(); f(); }); }; on('hide', () => this.onHide()); on('snap', () => this.onSnap()); on('exit', () => this.onExit()); root.append(e);
  }
  open(on: boolean) { this.el.classList.toggle('on', on); this.note.classList.remove('on'); }
  bare(on: boolean) { this.el.classList.toggle('bare', on); }
  filter(i: number) { this.chips.forEach((b, k) => b.setAttribute('aria-checked', String(k === i))); }
  flash() { const b = this.blink; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
  say(t: string) { this.note.textContent = t; this.note.classList.add('on'); clearTimeout(this.timer); this.timer = window.setTimeout(() => this.note.classList.remove('on'), 2200); }
}
