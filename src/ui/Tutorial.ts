import './v12.css';
import type { Device } from '../core/Pad';
import { keyFor, settings } from '../core/Settings';
import { glyph } from './xbox';

export const TUTORIAL_KEY = 'echotide.tutorial.v1';
/** What the lesson watches: the stick as the body heard it, and what came of it. */
export interface Lesson { up: number; lift: number; boost: boolean; pitch: number; dashes: number; airborne: boolean; logOpen: boolean; finds: number; /** Not now: a sheet is up, or a journey is under way. */ wait: boolean }
interface Step { title: string; how: Record<Device, () => string>; say: string; /** Said instead while a controller flies like a plane. */ flight?: string }
const k = (...c: string[]) => c.map((t) => `<kbd>${t}</kbd>`).join(''), or = ' or ', stick = (d: string) => `left stick ${d}`;
const STEPS: Step[] = [
  { title: 'Swim up', say: 'Up is up. Your dolphin swims by itself, so just point the nose.', flight: 'Like flying a plane: pull back to climb. Your dolphin swims by itself.', how: { keyboard: () => `Hold ${k(keyFor('up'))}${or}${k('↑')}`, gamepad: () => `${settings.flight ? 'Pull' : 'Push'} ${glyph('LS')} ${stick(settings.flight ? 'down' : 'up')}`, touch: () => `Slide your left thumb ${settings.invertY ? 'down' : 'up'}` } },
  { title: 'Dive down', say: 'Turn at the same time to spiral. Let go and you level out.', how: { keyboard: () => `Hold ${k(keyFor('down'))}${or}${k(keyFor('dive'))}`, gamepad: () => `${settings.flight ? 'Push' : 'Pull'} ${glyph('LS')} ${stick(settings.flight ? 'up' : 'down')}, or hold ${glyph('B')}`, touch: () => `Slide your left thumb ${settings.invertY ? 'up' : 'down'}` } },
  { title: 'Boost and dash', say: 'A press dashes. Keep it held for speed.', how: { keyboard: () => `Hold ${k(keyFor('boost'))}`, gamepad: () => `Pull ${glyph('RT')}`, touch: () => 'Hold <b>Dash</b>' } },
  { title: 'Breach the surface', say: 'Leap clear of the sea. Press it again in the air to flip.', how: { keyboard: () => `Press ${k(settings.simple ? keyFor('rise') : 'Shift')}${settings.simple ? '' : ' twice'}`, gamepad: () => `Press ${glyph('A')}`, touch: () => 'Tap <b>Dash</b> twice' } },
  { title: 'Explore', say: 'The arrow under your name leads to the nearest hidden thing.', how: { keyboard: () => `Open the log with ${k(keyFor('log'))}, or find something`, gamepad: () => `Open the log with ${glyph('view')}, or find something`, touch: () => (settings.neat ? 'Look in <b>Menu</b>, or find something' : 'Tap the compass, or find something') } },
];

/** Five things worth knowing, learned by doing them. It never stops the game, and it can always be sent away. */
export class Tutorial {
  readonly el = document.createElement('aside'); on = false; at = 0; onGesture = () => {}; onStep = () => {}; onEnd = (_done: boolean) => {}; private held = 0; private glad = 0; private from = { dashes: 0, finds: 0 }; private key = ''; private due = false; private readonly $: Record<string, HTMLElement> = {};
  constructor(private readonly root: HTMLElement) {
    const e = this.el; e.id = 'tutorial'; e.className = 'tut'; e.setAttribute('role', 'status'); e.innerHTML = `<header><i data-t="n"></i><b data-t="title"></b><button data-t="skip">Skip</button></header><p class="tut-how" data-t="how"></p><p class="tut-say" data-t="say"></p><div class="tut-dots">${STEPS.map(() => '<i></i>').join('')}</div>`; e.querySelectorAll<HTMLElement>('[data-t]').forEach((n) => (this.$[n.dataset.t!] = n));
    this.$.skip.addEventListener('click', () => { this.onGesture(); this.$.skip.blur(); this.end(false); }); root.append(e);
  }
  get seen() { try { return localStorage.getItem(TUTORIAL_KEY) !== null; } catch { return true; } }
  /** Offer it once. Review links, frozen scenes and automated browsers are left alone unless they ask with `?tutorial=1`; `?tutorial=0` never shows it. */
  greet(quiet: boolean, ask: string | null) { this.due = ask === '1' || (ask !== '0' && !quiet && !navigator.webdriver && !this.seen); }
  /** Begin, or begin again, as soon as there is nothing in the way. */
  start() { this.end(false, true); this.due = true; }
  end(done: boolean, silent = false) { this.due = false; if (!this.on) return; this.on = false; this.root.classList.remove('tutoring'); if (silent) return; try { localStorage.setItem(TUTORIAL_KEY, done ? 'done' : 'skipped'); } catch { /* private mode */ } this.onEnd(done); }
  frame(dt: number, d: Device, s: Lesson) {
    if (!this.on) { if (!this.due || s.wait) return; this.due = false; this.on = true; this.at = 0; this.begin(s); this.root.classList.add('tutoring'); }
    if (this.glad > 0) { if (s.wait && this.at < STEPS.length - 1) return; if ((this.glad -= dt) > 0) return; if (++this.at >= STEPS.length) { this.end(true); return; } this.begin(s); }
    else if (this.passed(dt, s)) { this.glad = 0.7; this.el.classList.add('done'); this.onStep(); return; }
    const key = `${this.at}|${d}|${settings.neat}|${settings.preset}|${settings.invertY}|${settings.invertPitch}|${keyFor('up')}${keyFor('down')}${keyFor('dive')}${keyFor('boost')}${keyFor('rise')}${keyFor('log')}`; if (key === this.key) return; this.key = key; const S = STEPS[this.at]; this.el.dataset.step = String(this.at + 1); this.$.n.textContent = `${this.at + 1}/${STEPS.length}`; this.$.title.textContent = S.title; this.$.how.innerHTML = S.how[d](); this.$.say.textContent = d === 'gamepad' && settings.flight && S.flight ? S.flight : S.say; this.el.querySelectorAll('.tut-dots i').forEach((n, i) => { n.className = i < this.at ? 'was' : i === this.at ? 'now' : ''; });
  }
  private begin(s: Lesson) { this.held = this.glad = 0; this.key = ''; this.from = { dashes: s.dashes, finds: s.finds }; this.el.classList.remove('done'); }
  private passed(dt: number, s: Lesson) {
    const keep = (on: boolean, sec: number) => { this.held = on ? this.held + dt : 0; return this.held > sec; }; switch (this.at) {
      case 0: return keep((s.up > 0.25 || s.lift > 0.25) && s.pitch > 0.12, 0.12); case 1: return keep((s.up < -0.25 || s.lift < -0.25) && s.pitch < -0.12, 0.12);
      case 2: return s.dashes > this.from.dashes || keep(s.boost, 0.35); case 3: return s.airborne || keep(s.lift > 0.25, 1.5); default: return s.logOpen || s.finds > this.from.finds;
    }
  }
}
