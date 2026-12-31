import { B } from '../core/Pad';
import { world } from '../core/WorldState';
import { svg } from './glyphs';
import { GEAR } from './PauseHub';
import { glyph, navHint, type Glyph, type PadVerbs } from './xbox';

interface Row { g: Glyph[]; /** Button numbers that light this row up; -1 and -2 are the left and right stick. */ on: number[]; title: string; note: (v: PadVerbs) => string }
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const ROWS: [Row[], Row[]] = [[
  { g: ['LT'], on: [B.LT], title: 'Slow and glide', note: (v) => cap(v.lt) },
  { g: ['LB'], on: [B.LB], title: 'Previous animal', note: (v) => (v.kit ? `Hold, then X: ${v.kit.two}` : 'One up the rail') },
  { g: ['LS'], on: [-1, B.L3], title: 'Climb, dive and turn', note: (v) => (world.god ? 'D-pad picks, press to use' : `${cap(v.move)}. Press: God mode`) },
  { g: ['updown'], on: [B.Up, B.Down], title: 'Change scale', note: () => 'Up larger, down smaller. LB: map zoom. RB, down: Micro-Lens' },
  { g: ['left'], on: [B.Left], title: 'Wild feed', note: () => 'Whisper, Stream, Off. With LB, camouflage' },
  { g: ['right'], on: [B.Right], title: 'Travel', note: () => 'Eras and coasts. With LB, animals' },
  { g: ['view'], on: [B.View], title: 'Explorer’s Log, photo', note: () => 'Tap: log. Hold: Photo Mode' },
  { g: ['menu'], on: [B.Menu], title: 'Menu', note: () => 'Everything else. With LB, sound' },
], [
  { g: ['RT'], on: [B.RT], title: 'Speed and dash', note: () => 'Full pull dashes, twice breaches' },
  { g: ['RB'], on: [B.RB], title: 'Next animal', note: (v) => (v.kit ? `Hold, then X: ${v.kit.three}` : 'One down the rail') },
  { g: ['Y'], on: [B.Y], title: 'Become', note: (v) => (v.become ? 'Whoever the frame is on' : 'In the atom, forge') },
  { g: ['X'], on: [B.X], title: 'Signature, and bite', note: (v) => (v.kit ? `${cap(v.x)}. Hold: rally` : cap(v.x)) },
  { g: ['B'], on: [B.B], title: 'Dive, or close', note: (v) => (v.b ? `${cap(v.b)}; closes anything open` : 'Closes anything open') },
  { g: ['A'], on: [B.A], title: 'Rise, leap, tricks', note: (v) => cap(v.a) },
  { g: ['RS'], on: [-2], title: 'Camera', note: () => 'Look around the body' },
  { g: ['R3'], on: [B.R3], title: 'Centre, or aim', note: () => 'Leviathan weak points' },
]];
/** The controller itself, in the game's line style. Parts light up as they are pressed. */
const ART = `<svg class="xmap-art" viewBox="0 0 300 208" aria-hidden="true">
  <path data-on="${B.LT}" d="M74 30c1-15 8-24 20-24 8 0 12 6 12 16v6z"/><path data-on="${B.RT}" d="M226 30c-1-15-8-24-20-24-8 0-12 6-12 16v6z"/>
  <path data-on="${B.LB}" d="M56 46c6-9 16-13 29-13h33l-4 11H78c-8 0-14 1-22 2z"/><path data-on="${B.RB}" d="M244 46c-6-9-16-13-29-13h-33l4 11h36c8 0 14 1 22 2z"/>
  <path class="body" d="M92 48h116c26 0 42 10 50 36l20 72c6 24-4 42-22 42-12 0-20-7-28-18l-15-20c-4-6-9-8-16-8h-94c-7 0-12 2-16 8l-15 20c-8 11-16 18-28 18-18 0-28-18-22-42l20-72c8-26 24-36 50-36z"/>
  <circle data-on="-1" cx="92" cy="86" r="19"/><circle data-on="-1" class="cap" cx="92" cy="86" r="11"/><g data-on="-2 ${B.R3}"><circle cx="182" cy="126" r="19"/><circle class="cap" cx="182" cy="126" r="11"/></g>
  <path d="M110 106h12v12h12v12h-12v12h-12v-12H98v-12h12z"/><path data-on="${B.Up}" d="M110 106h12v12h-12z"/><path data-on="${B.Down}" d="M110 130h12v12h-12z"/><path data-on="${B.Left}" d="M98 118h12v12H98z"/><path data-on="${B.Right}" d="M122 118h12v12h-12z"/>
  <circle data-on="${B.View}" cx="134" cy="86" r="6"/><circle data-on="${B.Menu}" cx="166" cy="86" r="6"/><circle class="guide" cx="150" cy="65" r="9"/><path class="guide" d="m146 61 8 8M154 61l-8 8"/>
  <circle class="fy" data-on="${B.Y}" cx="214" cy="68" r="9"/><circle class="fx" data-on="${B.X}" cx="196" cy="86" r="9"/><circle class="fb" data-on="${B.B}" cx="232" cy="86" r="9"/><circle class="fa" data-on="${B.A}" cx="214" cy="104" r="9"/>
</svg>`;
const ICON = { lab: svg('<path d="M9.500 3v6L4.500 18a2 2 0 0 0 1.800 3h11.400a2 2 0 0 0 1.800-3l-5-9V3M8 3h8M7 15h10"/>'), play: svg('<path d="M8 5.500v13l10-6.500z"/>') };

/** Every binding at a glance, for the body you are in. The game waits while it is open. */
export class ControllerMap {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onLab = () => {}; onSettings = () => {}; onGesture = () => {};
  private readonly notes: [HTMLElement, Row][] = []; private readonly lights: [Element, number[]][] = []; private readonly state: HTMLElement; private lit = '';
  constructor(root: HTMLElement) {
    const e = this.el; e.id = 'controller-map'; e.className = 'xmap'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Controller map');
    const row = (r: Row, i: number, side: number) => `<li data-on="${r.on.join(' ')}" data-row="${side * 8 + i}"><span class="xmap-g">${r.g.map(glyph).join('')}</span><div><b>${r.title}</b><small></small></div></li>`;
    e.innerHTML = `<div class="xmap-card"><header><h2>Controller map</h2><p class="xmap-state"></p><button class="close" aria-label="Close the controller map">×</button></header><div class="xmap-body"><ul>${ROWS[0].map((r, i) => row(r, i, 0)).join('')}</ul>${ART}<ul>${ROWS[1].map((r, i) => row(r, i, 1)).join('')}</ul></div><footer><div class="xmap-go"><button data-go="play" data-nav-first>${ICON.play}Resume</button><button data-go="lab">${ICON.lab}Creature Lab</button><button data-go="settings">${GEAR}Controls & Settings</button></div></footer></div>`;
    e.querySelector('footer')!.append(navHint()); this.state = e.querySelector('.xmap-state')!; e.querySelectorAll<HTMLElement>('[data-row]').forEach((li) => this.notes.push([li.querySelector('small')!, ROWS.flat()[Number(li.dataset.row)]])); e.querySelectorAll('[data-on]').forEach((n) => this.lights.push([n, n.getAttribute('data-on')!.split(' ').map(Number)]));
    const press = (q: string, f: () => void) => e.querySelector(q)!.addEventListener('click', () => { this.onGesture(); f(); }); press('.close', () => this.toggle(false)); press('[data-go=play]', () => this.toggle(false)); press('[data-go=lab]', () => { this.toggle(false); this.onLab(); }); press('[data-go=settings]', () => { this.toggle(false); this.onSettings(); });
    e.addEventListener('pointerdown', (ev) => { if (ev.target === e) this.toggle(false); }); root.append(e);
  }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; this.el.classList.toggle('on', on); if (on) this.el.querySelector('.xmap-card')!.scrollTop = 0; this.onToggle(on); }
  /** Say what the buttons do for the body you are in, and light up whatever is pressed. */
  frame(v: PadVerbs, name: string, down: readonly boolean[], left: boolean, right: boolean) {
    if (!this.open) return; for (const [e, r] of this.notes) { const t = r.note(v); if (e.textContent !== t) e.textContent = t; } const s = name ? `${name} connected` : 'Press any button on your controller to connect'; if (this.state.textContent !== s) { this.state.textContent = s; this.state.classList.toggle('live', !!name); }
    const key = `${down.map(Number).join('')}${left}${right}`; if (key === this.lit) return; this.lit = key; for (const [e, on] of this.lights) e.classList.toggle('lit', on.some((b) => (b === -1 ? left : b === -2 ? right : down[b])));
  }
}
