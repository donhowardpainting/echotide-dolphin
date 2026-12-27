import './hud.css';
import { ALL_FORMS, FORMS, RUNGS, type FormId, type RungId } from '../core/forms';
import type { Journal } from '../game/Journal';

const svg = (p: string, v = 24) => `<svg viewBox="0 0 ${v} ${v}" aria-hidden="true">${p}</svg>`;
const I = {
  sound: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'), mute: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="m16 9.500 5 5M21 9.500l-5 5"/>'),
  book: svg('<path d="M5 4.500h9.500a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9.500M8.500 8h5"/>'), in: svg('<path d="M12 4v15M6 13l6 6 6-6"/>'), out: svg('<path d="M12 20V5M6 11l6-6 6 6"/>'), boost: svg('<path d="m5 6 6 6-6 6M12.500 6l6 6-6 6"/>'), become: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2.600"/>'),
};
const AB: Record<FormId, string> = {
  star: '<circle cx="12" cy="13" r="5"/><path d="M12 5V2M5.500 8 3.500 6M18.500 8l2-2M8 6c0-3 8-3 8 0"/>', planet: '<circle cx="12" cy="12" r="8.500"/><path d="M4 10c4-3 6 3 9 0s5-1 7 0M4.500 15c4-3 6 3 9 0s4-1 6 0"/>', whale: '<path d="M3 12c3-6 6-6 9 0s6 6 9 0"/><path d="M3 17c3-4 6-4 9 0s6 4 9 0"/>', dolphin: '<circle cx="6" cy="12" r="1.500"/><path d="M10 8a6 6 0 0 1 0 8M13.500 5.500a10 10 0 0 1 0 13M17 3a14 14 0 0 1 0 18"/>', crab: '<path d="M5 14c0-6 4-9 9-9l-3 4 6-1c0 6-4 10-9 10z"/>',
  micro: '<circle cx="12" cy="12" r="3.500"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2 2M16.400 16.400l2 2M18.400 5.600l-2 2M7.600 16.400l-2 2"/>', atom: '<circle cx="12" cy="12" r="1.800"/><ellipse cx="12" cy="12" rx="9.500" ry="3.800" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9.500" ry="3.800" transform="rotate(-30 12 12)"/>', manta: '<path d="M2 12c5-6 15-6 20 0-6-2-7 1-10 5-3-4-4-7-10-5z"/>', turtle: '<ellipse cx="12" cy="12" rx="7" ry="5.500"/><path d="m9 9 3-1.500L15 9v5l-3 1.500L9 14zM5 7 3 5M19 7l2-2M5 17l-2 2M19 17l2 2"/>', fish: '<path d="M3 12c4-6 10-5 13-1l4-3v8l-4-3c-3 4-9 5-13-1z"/>',
};
const SHORT: Record<RungId, string> = { star: 'Star', planet: 'Planet', whale: 'Whale', dolphin: 'Dolphin', crab: 'Crab', micro: 'Plankton', atom: 'Atom' };
const LG = Object.fromEntries(RUNGS.map((r) => [r, Math.log10(FORMS[r].metres)])) as Record<RungId, number>;
export interface Reticle { x: number; y: number; r: number; label: string; key: string; touch: string; kind: 'become' | 'dive' }
export interface HudFrame { form: FormId; log: number; ret: Reticle | null; journal: Journal; touch: boolean; busy: boolean; depth: string }

export class HUD {
  readonly root = document.getElementById('hud')!; private $: Record<string, HTMLElement> = {}; private last: Record<string, string> = {}; private rows: HTMLElement[] = []; private ys: number[] = []; private H = 0; private tT = 0; private timer = 0;
  onMute = () => {}; onAbility = () => {}; onBecome = () => {}; onDive = () => {}; onRise = () => {}; onRung = (_: number) => {}; onBoost = (_: boolean) => {}; onGesture = () => {};
  constructor() {
    this.root.innerHTML = `
      <header class="id"><h1 data-k="name"></h1><p><b data-k="size"></b><span data-k="depth"></span></p></header>
      <div class="tr"><button class="score" data-k="score" aria-expanded="false" aria-label="Discovery journal"><span data-k="pts">0</span>${I.book}</button><button class="ic" data-k="mute" aria-label="Mute sound" aria-pressed="false">${I.sound}</button></div>
      <nav class="lad" aria-label="Scale ladder"><button class="step" data-k="rise" aria-label="Rise to a larger scale">${I.out}<kbd>X</kbd></button><div class="track" data-k="track"><svg data-k="ticks"></svg><i class="needle" data-k="needle"></i>${RUNGS.map((r, i) => `<button class="rung" data-r="${i}" aria-label="${FORMS[r].name}, ${FORMS[r].scale}"><em>${i + 1}</em><span>${SHORT[r]}</span></button>`).join('')}</div><button class="step" data-k="dive" aria-label="Dive to a smaller scale">${I.in}<kbd>Z</kbd></button></nav>
      <button class="ret" data-k="ret"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M2 24V2h22M76 2h22v22M98 76v22H76M24 98H2V76" vector-effect="non-scaling-stroke"/></svg><span class="tag"><kbd data-k="rk"></kbd><span data-k="rl"></span></span></button>
      <p class="toast" data-k="toast" role="status"></p>
      <p class="hint" data-k="hint"></p>
      <section class="book" data-k="book" aria-label="Discovery journal"></section>
      <div class="pad"><button class="act" data-k="act"></button><button class="bst" data-k="bst" aria-label="Boost">${I.boost}</button><button class="bec" data-k="bec">${I.become}<span data-k="becT"></span></button></div>
      <div class="stick" data-k="stick"><b></b></div><div class="rest" data-k="rest"><b></b></div>`;
    this.root.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => (this.$[e.dataset.k!] = e)); this.rows = [...this.root.querySelectorAll<HTMLElement>('.rung')];
    const tap = (k: string, f: () => void) => { const e = this.$[k]; e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); this.onGesture(); f(); }); e.addEventListener('click', (ev) => { if (ev.detail === 0) { this.onGesture(); f(); } }); };
    tap('mute', () => this.onMute()); tap('act', () => this.onAbility()); tap('bec', () => this.onBecome()); tap('ret', () => this.onBecome()); tap('rise', () => this.onRise()); tap('dive', () => this.onDive()); tap('score', () => this.toggleBook());
    this.rows.forEach((e, i) => { e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); this.onGesture(); this.onRung(i); }); e.addEventListener('click', (ev) => { if (ev.detail === 0) this.onRung(i); }); });
    const b = this.$.bst; b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.onGesture(); this.onBoost(true); b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => { this.onBoost(false); b.classList.remove('down'); });
    new ResizeObserver(() => this.layout()).observe(this.$.track);
  }
  private set(k: string, v: string, html = false) { if (this.last[k] === v) return false; this.last[k] = v; if (html) this.$[k].innerHTML = v; else this.$[k].textContent = v; return true; }
  /** True logarithmic spacing when there is room; evenly spaced rungs with stretched decades when there is not. */
  private y(l: number) { const top = LG.star, bot = LG.atom; if (this.H > 430) return ((top - l) / (top - bot)) * this.H; for (let i = 0; i < RUNGS.length - 1; i++) { const a = LG[RUNGS[i]], b = LG[RUNGS[i + 1]]; if (l >= b || i === RUNGS.length - 2) return ((i + (a - l) / (a - b)) / (RUNGS.length - 1)) * this.H; } return 0; }
  private layout() {
    this.H = this.$.track.clientHeight; if (!this.H) return; this.ys = RUNGS.map((r) => this.y(LG[r])); this.rows.forEach((e, i) => { e.style.top = `${this.ys[i]}px`; const gap = Math.min(i ? this.ys[i] - this.ys[i - 1] : 99, i < 6 ? this.ys[i + 1] - this.ys[i] : 99); e.style.height = `${Math.min(44, Math.max(18, gap))}px`; });
    let d = ''; for (let l = 9; l >= -9; l--) { const y = this.y(l).toFixed(1); d += `M0 ${y}h${l % 3 ? 5 : 10}`; } this.$.ticks.innerHTML = `<path d="M.75 0V${this.H}" opacity=".5"/><path d="${d}" opacity=".6"/><path class="done" d=""/>`;
  }
  muted(m: boolean) { this.$.mute.innerHTML = m ? I.mute : I.sound; this.$.mute.setAttribute('aria-pressed', String(m)); }
  toast(t: string, sub = '', big = false) { const e = this.$.toast; e.innerHTML = ''; const b = document.createElement('b'); b.textContent = t; e.append(b); if (sub) { const s = document.createElement('span'); s.textContent = sub; e.append(s); } e.classList.toggle('big', big); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(this.timer); this.timer = window.setTimeout(() => e.classList.remove('on'), big ? 3600 : 2300); }
  clearToast() { clearTimeout(this.timer); this.$.toast.classList.remove('on'); }
  hint(form: FormId, touch: boolean, on: boolean) { const f = FORMS[form], k = (a: string, b: string) => `<span><kbd>${a}</kbd>${b}</span>`; this.$.hint.classList.toggle('on', on && !touch); if (on) this.set('hint', k('WASD', f.move) + k('Shift', f.world === 'ocean' && form === 'crab' ? 'hop' : 'faster') + k('Space', f.ability.toLowerCase()) + (f.world === 'ocean' ? k('E', 'become') : '') + (f.in ? k('Z', 'smaller') : '') + (f.out ? k('X', 'larger') : ''), true); }
  toggleBook(force?: boolean) { const on = this.$.book.classList.toggle('on', force); this.$.score.setAttribute('aria-expanded', String(on)); this.tT = 0; }
  frame(f: HudFrame, dt: number) {
    const F = FORMS[f.form], $ = this.$, c = this.root.classList; if (f.touch) c.add('touch'); c.toggle('busy', f.busy); if (this.set('name', F.name)) { $.name.classList.remove('in'); void $.name.offsetWidth; $.name.classList.add('in'); } this.set('size', F.scale); this.set('depth', f.depth); this.set('pts', f.journal.score.toLocaleString('en'));
    const y = this.y(f.log); $.needle.style.transform = `translateY(${y.toFixed(1)}px)`; const line = $.ticks.querySelector('.done'); if (line) line.setAttribute('d', `M.75 0V${y.toFixed(1)}`);
    if (this.last.rung !== F.rung) { this.last.rung = F.rung; this.rows.forEach((e, i) => { const on = RUNGS[i] === F.rung; e.classList.toggle('on', on); if (on) e.setAttribute('aria-current', 'step'); else e.removeAttribute('aria-current'); }); } this.rows.forEach((e, i) => e.classList.toggle('rang', f.journal.chain.includes(RUNGS[i])));
    ($.dive as HTMLButtonElement).disabled = !F.in; ($.rise as HTMLButtonElement).disabled = !F.out; if (this.last.ab !== f.form) { this.last.ab = f.form; $.act.innerHTML = `${svg(AB[f.form])}<span>${F.ability}</span>`; $.act.setAttribute('aria-label', F.ability); }
    const r = f.ret; $.ret.classList.toggle('on', !!r); $.ret.style.pointerEvents = r ? 'auto' : 'none'; $.bec.classList.toggle('on', !!r); if (r) { $.ret.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)`; const s = `${(r.r * 2).toFixed(0)}px`; $.ret.style.width = $.ret.style.height = s; $.ret.style.margin = `${-r.r}px 0 0 ${-r.r}px`; this.set('rk', r.key); this.set('rl', r.label); this.set('becT', r.touch); $.ret.setAttribute('aria-label', r.label); }
    this.tT -= dt; if (this.tT < 0 && $.book.classList.contains('on')) { this.tT = 0.4; const j = f.journal; this.set('book', `<h2>Journal</h2><dl><div><dt>Creatures become</dt><dd>${j.possessed}</dd></div><div><dt>Breaches</dt><dd>${j.breaches}</dd></div><div><dt>Highest leap</dt><dd>${j.bestLeap.toFixed(1)} m</dd></div><div><dt>Arches threaded</dt><dd>${j.arches}</dd></div><div><dt>Longest resonance</dt><dd>${j.bestChain} of 7 scales</dd></div><div><dt>Personal best</dt><dd>${j.best.toLocaleString('en')}</dd></div></dl><h3>Forms inhabited, ${j.forms.size} of ${ALL_FORMS.length}</h3><ul>${ALL_FORMS.map((a) => `<li class="${j.forms.has(a) ? 'on' : ''}">${FORMS[a].name}</li>`).join('')}</ul>`, true); }
  }
  stick(x: number, y: number, dx: number, dy: number, on: boolean) { const s = this.$.stick; s.style.display = on ? 'block' : 'none'; this.$.rest.style.opacity = on ? '0' : ''; if (!on) return; s.style.left = `${x}px`; s.style.top = `${y}px`; (s.firstElementChild as HTMLElement).style.transform = `translate(${dx * 40}px, ${dy * 40}px)`; }
}
