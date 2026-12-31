import './micro.css';
import { svg } from '../ui/glyphs';
import { glyph } from '../ui/xbox';
import type { Device } from '../core/Pad';
import type { MicroDiscovery } from './microCodex';
import type { Frame, Label } from './MicroScene';
import { DEEPEST_LEVEL, ELEMENTS, LEVELS, measure, roundLength, SUBJECTS, type Subject } from './MicroSubjects';
import { magic } from '../ui/Magic';

export const LENS = svg('<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5M10.500 8v5M8 10.500h5"/>');
/** One picture for each level, for the codex and the toast. */
export const LEVEL_ICON = [svg('<path d="M3 12c4-5.500 10-6 14-1.500l4-3v9l-4-3C13 18 7 17.500 3 12z"/><circle cx="7.500" cy="11.500" r=".6"/>'), svg('<path d="M3.500 8 8 5l4.500 3v5L8 16l-4.500-3zM12.500 8 17 5l3.500 3v5L17 16l-4.500-3M8 16v4M17 16v4"/>'), svg('<circle cx="12" cy="12" r="8.500"/><circle cx="13.500" cy="11" r="3.200"/><path d="M6.500 14.500c1.500-.8 2.500.8 4 2.500"/>'), svg('<path d="M7 3c0 6 10 6 10 12s-3 6-3 6M17 3c0 6-10 6-10 12s3 6 3 6M8.500 6h7M8.500 15h7"/>'), svg('<circle cx="12" cy="12" r="1.800"/><ellipse cx="12" cy="12" rx="9" ry="3.600"/><ellipse cx="12" cy="12" rx="9" ry="3.600" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.600" transform="rotate(120 12 12)"/>')];
const ARROW = (d: string) => svg(`<path d="${d}"/>`), key = (k: string) => `<kbd>${k}</kbd>`;
const HINTS: Record<Device, string> = { keyboard: `<span>${key('Scroll')}or${key('[')}${key(']')}zoom</span><span>Drag or${key('WASD')}turn</span><span>${key('Esc')}leave</span>`, gamepad: `<span>${glyph('RT')}deeper</span><span>${glyph('LT')}out</span><span>${glyph('LS')}turn</span><span>${glyph('LB')}${glyph('RB')}subject</span><span>${glyph('B')}leave</span>`, touch: '<span>Pinch to zoom</span><span>Drag to turn</span>' };
export interface MicroModel { subject: Subject; t: number; /** Metres to a CSS pixel. */ perPx: number; labels: Label[]; orbital?: string; found: number; total: number; device: Device }

/** What is written round the lens: how big things are, what they are, and the ways about. Laid out as a grid, so nothing can land on anything else. */
export class MicroHUD {
  readonly el = document.createElement('section'); onExit = () => {}; onZoom = (_: number) => {}; /** To this depth. */ onSeek = (_: number) => {}; onSubject = (_: string) => {}; onStep = (_: 1 | -1) => {}; onCodex = () => {}; onGesture = () => {}; onTurn = (_x: number, _y: number) => {}; onPinch = (_: number) => {}; picking = false;
  private readonly $: Record<string, HTMLElement> = {}; private last: Record<string, string> = {}; private readonly tags: HTMLElement[] = []; private readonly slider: HTMLInputElement; private toastT = 0; private readonly fingers = new Map<number, [number, number]>(); private readonly watch: ResizeObserver; private box: Frame | null = null; bar = { px: 0, text: '', value: 0, unit: '' };
  constructor(private readonly root: HTMLElement) {
    const e = this.el; e.id = 'micro'; e.className = 'micro'; e.setAttribute('aria-label', 'Micro-Lens'); e.innerHTML = `<div class="mz-tags" data-m="tags" aria-hidden="true"></div>
<header class="mz-head"><button data-m="prev" aria-label="Previous subject">${ARROW('m14.500 6-6 6 6 6')}</button><button class="mz-name" data-m="pick" aria-haspopup="listbox" aria-expanded="false"><i></i><b data-m="name"></b>${ARROW('m7 10 5 5 5-5')}</button><button data-m="next" aria-label="Next subject">${ARROW('m9.500 6 6 6-6 6')}</button></header>
<div class="mz-side"><button class="mz-dex" data-m="dex" aria-label="Micro codex">${LENS}<em data-m="count"></em></button><button class="mz-exit" data-m="exit" aria-label="Leave the Micro-Lens">${ARROW('M6 6l12 12M18 6 6 18')}</button></div>
<div class="mz-stage" data-m="stage"></div>
<div class="mz-zoom"><button data-m="out" aria-label="Zoom out">${ARROW('M6 12h12')}</button><div class="mz-rail"><div class="mz-stops">${LEVELS.map((l, i) => `<button data-stop="${i}" style="--at:${i / DEEPEST_LEVEL}" aria-label="${l.name}"><span>${l.name}</span></button>`).join('')}</div><input type="range" min="0" max="${DEEPEST_LEVEL}" step="0.01" value="0" aria-label="Zoom" tabindex="-1"/></div><button data-m="in" aria-label="Zoom in">${ARROW('M6 12h12M12 6v12')}</button></div>
<div class="mz-scale" role="img" data-m="scale"><b data-m="len"></b><i data-m="bar"></i></div>
<article class="mz-card"><div class="mz-el" data-m="el"><sup data-m="z"></sup><b data-m="sym"></b></div><div><h2><span data-m="level" aria-live="polite"></span> <small data-m="range"></small></h2><p data-m="say"></p><p class="mz-orb" data-m="orb"></p></div></article>
<footer class="mz-hint" data-m="hint"></footer>
<div class="mz-list" data-m="list" role="listbox" aria-label="Subjects">${SUBJECTS.map((s) => `<button role="option" data-subject="${s.id}" style="--c:${s.color}"><i></i>${s.name}</button>`).join('')}</div>
<div class="xp-toast mz-toast" data-m="toast" role="status" aria-live="polite"><i></i><div><small></small><b></b><p></p></div><em></em></div>`;
    for (const n of e.querySelectorAll<HTMLElement>('[data-m]')) this.$[n.dataset.m!] = n; this.slider = e.querySelector('input')!; root.append(e); const on = (k: string, f: () => void) => this.$[k].addEventListener('click', () => { this.onGesture(); f(); this.$[k].blur(); });
    on('prev', () => this.onStep(-1)); on('next', () => this.onStep(1)); on('exit', () => this.onExit()); on('dex', () => this.onCodex()); on('pick', () => this.pick()); on('in', () => this.onZoom(0.5)); on('out', () => this.onZoom(-0.5)); this.slider.addEventListener('input', () => { this.onGesture(); this.onSeek(Number(this.slider.value)); }); this.slider.addEventListener('change', () => this.slider.blur());
    e.addEventListener('click', (v) => { const b = (v.target as Element).closest<HTMLElement>('[data-stop],[data-subject]'); if (!b) return; this.onGesture(); b.blur(); if (b.dataset.stop) this.onSeek(Number(b.dataset.stop)); else { this.pick(false); this.onSubject(b.dataset.subject!); } });
    // One finger turns it, two pinch. The game's own canvas hears none of this.
    e.addEventListener('pointerdown', (v) => { this.onGesture(); if ((v.target as Element).closest('button, input, .mz-list')) return; if (this.picking) this.pick(false); e.setPointerCapture(v.pointerId); this.fingers.set(v.pointerId, [v.clientX, v.clientY]); });
    e.addEventListener('pointermove', (v) => { const p = this.fingers.get(v.pointerId); if (!p) return; const gap = () => { const [a, b] = [...this.fingers.values()]; return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; }, was = gap(), dx = v.clientX - p[0], dy = v.clientY - p[1]; p[0] = v.clientX; p[1] = v.clientY; const now = gap(); if (was > 8 && now > 8) this.onPinch(Math.log2(now / was)); else if (!was) this.onTurn(dx, dy); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) e.addEventListener(k, (v) => { this.fingers.delete((v as PointerEvent).pointerId); }); this.watch = new ResizeObserver(() => { this.box = null; }); this.watch.observe(this.$.stage);
  }
  private set(k: string, v: string) { if (this.last[k] === v) return false; this.last[k] = v; this.$[k].textContent = v; return true; }
  pick(on = !this.picking) { this.picking = on; this.$.list.classList.toggle('on', on); this.$.pick.setAttribute('aria-expanded', String(on)); if (on) this.$.list.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }); }
  show(on: boolean) { this.el.classList.toggle('on', on); this.root.classList.toggle('microing', on); this.fingers.clear(); this.pick(false); this.box = null; if (!on) { this.toastT = 0; this.$.toast.classList.remove('on'); } }
  /** The part of the screen left for the picture. */
  get frame(): Frame { if (this.box && this.box.w === innerWidth && this.box.h === innerHeight) return this.box; const b = this.$.stage.getBoundingClientRect(); return (this.box = { x: b.left + b.width / 2, y: b.top + b.height / 2, r: Math.max(40, Math.min(b.width, b.height) / 2), w: innerWidth, h: innerHeight }); }
  get full() { const b = this.$.stage.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; }
  found(d: MicroDiscovery, n: number, of: number) { const t = this.$.toast; t.style.setProperty('--c', '#ffc65c'); t.querySelector('i')!.innerHTML = LEVEL_ICON[d.level]; t.querySelector('small')!.textContent = `Micro discovery · ${LEVELS[d.level].name}`; t.querySelector('b')!.textContent = d.name; t.querySelector('p')!.textContent = d.fact; t.querySelector('em')!.textContent = `${n}/${of}`; this.toastT = 6.5; t.dataset.entry = d.id; magic.burst('micro', t); }
  /** Another scale of the world has opened. */ arrived(color: string) { const f = this.frame; magic.ripple(f.x, f.y, f.r, color); }
  update(m: MicroModel, dt: number) {
    const i = Math.round(m.t), L = LEVELS[i], s = m.subject, e = this.el; if (this.set('name', s.name)) { this.$.pick.style.setProperty('--c', s.color); e.style.setProperty('--c', s.color); for (const b of this.$.list.children) b.setAttribute('aria-selected', String((b as HTMLElement).dataset.subject === s.id)); }
    this.set('level', i === 2 ? s.cell.name : L.name); this.set('range', L.range); this.set('say', s.says[i]); this.set('count', `${m.found}/${m.total}`); e.dataset.level = L.id; const E = ELEMENTS[s.element]; e.classList.toggle('atomic', i === DEEPEST_LEVEL); if (i === DEEPEST_LEVEL) { this.set('level', E.name); this.set('z', String(E.z)); this.set('sym', E.id); this.set('orb', `${E.shells}. Showing ${m.orbital ?? E.orbitals[0].name}. The nucleus is drawn about 10,000 times too big.`); }
    if (document.activeElement !== this.slider || Math.abs(Number(this.slider.value) - m.t) > 0.6) this.slider.value = m.t.toFixed(2); const at = (m.t / DEEPEST_LEVEL).toFixed(4); if (this.last.at !== at) { this.last.at = at; e.style.setProperty('--t', at); this.slider.setAttribute('aria-valuetext', `${L.name}`); for (const b of e.querySelectorAll<HTMLElement>('[data-stop]')) b.classList.toggle('on', Number(b.dataset.stop) === i); }
    const room = Math.min(190, this.frame.w * 0.36), len = roundLength(room * m.perPx), px = len / m.perPx, q = measure(len); this.bar = { px, text: q.text, value: q.value, unit: q.unit }; if (this.set('len', q.text)) this.$.scale.setAttribute('aria-label', `Scale bar: ${q.text}`); this.$.bar.style.width = `${px.toFixed(1)}px`;
    if (this.last.dev !== m.device) { this.last.dev = m.device; this.$.hint.innerHTML = HINTS[m.device]; e.dataset.device = m.device; this.box = null; } this.toastT -= dt; this.$.toast.classList.toggle('on', this.toastT > 0); this.tag(m.labels);
  }
  /** Names beside the things they belong to, kept inside the picture and off one another. */
  private tag(l: Label[]) {
    const T = this.tags, b = this.full, taken: [number, number, number, number][] = []; if (this.toastT > 0) { const t = this.$.toast.getBoundingClientRect(); taken.push([t.left, t.top, t.right, t.bottom]); } while (T.length < l.length) { const n = document.createElement('span'); n.innerHTML = '<i></i><b></b>'; this.$.tags.append(n); T.push(n); }
    T.forEach((n, i) => { const m = l[i]; let k = m ? m.k : 0; if (k > 0.02) { const t = n.lastElementChild as HTMLElement; if (t.textContent !== m.text) { t.textContent = m.text; n.dataset.w = ''; } const w = Number((n.dataset.w ||= String(t.offsetWidth || 60))), h = 22, left = m.x + 20 + w > b.right, x0 = left ? m.x - 14 - w : m.x + 14, x1 = x0 + w, y0 = m.y - h / 2; if (x0 < b.left || x1 > b.right || y0 < b.top || y0 + h > b.bottom || taken.some(([a, c, d, e]) => x0 < d + 6 && x1 > a - 6 && y0 < e + 3 && y0 + h > c - 3)) k = 0; else { taken.push([x0, y0, x1, y0 + h]); n.classList.toggle('left', left); n.style.transform = `translate(${m.x.toFixed(1)}px, ${m.y.toFixed(1)}px)`; } } n.style.opacity = k.toFixed(2); });
  }
}
/** The page of the codex that belongs to the lens. */
export function microEntries(all: readonly MicroDiscovery[], has: (id: string) => boolean) {
  return all.map((d) => { const got = has(d.id), s = d.subjects.length > 4 ? 'Almost anything' : d.subjects.map((i) => SUBJECTS.find((x) => x.id === i)!.name).join(', '); return `<li class="${got ? 'got' : 'lost'}" data-micro="${d.id}" style="--c:${['#7fe0b0', '#ff9a7a', '#c79bff', '#6cc4ff', '#ffc65c'][d.level]}"><i>${LEVEL_ICON[d.level]}</i><div><b>${got ? d.name : 'Not yet seen'}</b><small>${LEVELS[d.level].name} · ${s}</small><p>${got ? d.fact : d.hint}</p><button data-lens="${d.id}">${got ? 'Look again' : 'Look here'}</button></div></li>`; }).join('');
}
