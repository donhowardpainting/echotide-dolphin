import './v12.css';
import type { Device } from '../core/Pad';
import { ACTIONS, keyFor, keyName, SENSITIVITY, settings, type ActionId, type CameraDistance, type MicroQuality, type Preset } from '../core/Settings';
import type { Quality } from '../core/regions';
import { CLOUD, GEAR } from './PauseHub';
import { glyph, navHint, type Glyph } from './xbox';
import { ModeSwitch } from '../survival/ModeSwitch';
import { LearnedAISwitch } from '../ai/LearnedAISwitch';

/** What each action is called, and where it lives on a controller. */
const NAMED: Record<ActionId, [name: string, pad: Glyph[]]> = {
  up: ['Up', ['LS']], down: ['Down', ['LS']], left: ['Turn left', ['LS']], right: ['Turn right', ['LS']], boost: ['Boost, dash', ['RT']], rise: ['Rise, jump, breach', ['A']], dive: ['Dive, crouch', ['B']], ability: ['Signature ability', ['X']], become: ['Become', ['Y']], log: ['Explorer’s Log', ['view']], menu: ['Menu', ['menu']],
};
const SWITCH = { invertPitch: ['Invert pitch (flight style)', ''], invertY: ['Invert Y', 'For keys, mouse, touch and right stick'], pointerLock: ['Mouse aim', 'Click the sea to steer with the mouse, Esc lets go'], vibration: ['Controller vibration', 'Rumble for splashes, dashes and finds'], minimap: ['Minimap', 'Tap it for the World Map<span class="set-keys">. ; and ’ zoom</span>'], goal: ['Goal tracker', 'What to do next, and the way to it'], allHud: ['Show every button', 'The full screen of readouts, on a phone'] } as const;
const PRESETS: [Preset, string, string][] = [['simple', 'Simple', 'Recommended.<br>Steer by the nose'], ['classic', 'Classic', 'Steer by the camera, as in version 11']], CAMERAS: [CameraDistance, string][] = [['close', 'Close'], ['normal', 'Normal'], ['wide', 'Wide']], MICROS: [MicroQuality, string][] = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];

/** Graphics in three words. Medium is still there in the World Map, on a big screen. */ const LOOKS: [Quality, string, string][] = [['auto', 'Auto', 'As sharp as it can be and still run smoothly'], ['high', 'Sharp', 'The most detail. Uses more battery'], ['low', 'Smooth', 'Lighter and cooler, for a slower phone']];

/** How the game is played: the scheme, the camera, the feel, and every key. Whatever is changed is kept at once. */
export class SettingsModal {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onChange = () => {}; onGraphics = (_: Quality) => {}; /** Asked for the account. */ onAccount = () => {}; onGesture = () => {}; /** The action waiting for a key. */ private waiting: ActionId | null = null; private readonly note: HTMLElement;
  constructor(root: HTMLElement) {
    const e = this.el; e.id = 'settings-modal'; e.className = 'sheet settings'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Controls and settings');
    const row = (k: keyof typeof SWITCH) => `<button class="set-row set-switch" role="switch" data-set="${k}"><span><b>${SWITCH[k][0]}</b><small>${SWITCH[k][1]}</small></span><i></i></button>`;
    e.innerHTML = `<div class="sheet-card"><header>${GEAR}<h2>Controls & Settings</h2><button class="close" aria-label="Close settings">×</button></header><div class="set-body"><div class="set-main">
      <div class="set-presets" role="group" aria-label="Control scheme">${PRESETS.map(([id, t, d], i) => `<button data-preset="${id}"${i ? '' : ' data-nav-first'}><b>${t}</b><small>${d}</small></button>`).join('')}</div>
      ${row('invertPitch')}${row('invertY')}<label class="set-row"><span><b>Look sensitivity</b><small>Mouse, touch and right stick</small></span><input type="range" data-set="mouseSensitivity" data-nudge="1" min="${SENSITIVITY.min}" max="${SENSITIVITY.max}" step="${SENSITIVITY.step}" aria-label="Look sensitivity"><output></output></label>
      <div class="set-row"><span><b>Camera distance</b></span><div class="set-seg" role="group" aria-label="Camera distance">${CAMERAS.map(([id, t]) => `<button data-camera="${id}">${t}</button>`).join('')}</div></div>${row('pointerLock')}${row('vibration')}<div class="set-row set-look"><span><b>Graphics</b><small></small></span><div class="set-seg" role="group" aria-label="Graphics">${LOOKS.map(([id, t]) => `<button data-graphics="${id}">${t}</button>`).join('')}</div></div>${row('minimap')}${row('goal')}${row('allHud')}<div class="set-row"><span><b>Micro-Lens detail</b></span><div class="set-seg" role="group" aria-label="Micro-Lens detail">${MICROS.map(([id, t]) => `<button data-microq="${id}">${t}</button>`).join('')}</div></div></div>
      <div class="set-keys"><h3><span>Keys and buttons</span><em class="set-live"></em></h3><ul>${ACTIONS.map((a) => `<li data-action="${a}"><span>${NAMED[a][0]}</span><button data-bind="${a}"><kbd></kbd></button><i>${NAMED[a][1].map(glyph).join('')}</i></li>`).join('')}</ul><p class="set-note" role="status"></p><button class="set-reset" data-reset>Reset to Defaults</button><button class="set-row set-account" data-account>${CLOUD}<span><b></b><small></small></span></button></div></div></div>`;
    const mode = new ModeSwitch(); mode.onGesture = () => this.onGesture(); e.querySelector('.set-main')!.append(mode.el); e.querySelector('.sheet-card')!.append(navHint()); this.note = e.querySelector('.set-note')!; const on = (q: string, f: (b: HTMLElement) => void) => e.querySelectorAll<HTMLElement>(q).forEach((b) => b.addEventListener('click', () => { this.onGesture(); f(b); }));
    on('.close', () => this.toggle(false)); e.addEventListener('pointerdown', (v) => { if (v.target === e) this.toggle(false); }); on('[data-preset]', (b) => settings.set({ preset: b.dataset.preset as Preset })); on('[data-camera]', (b) => settings.set({ cameraDistance: b.dataset.camera as CameraDistance })); on('[data-microq]', (b) => settings.set({ microQuality: b.dataset.microq as MicroQuality }));
    on('[data-graphics]', (b) => this.onGraphics(b.dataset.graphics as Quality)); on('[role=switch]', (b) => { const k = b.dataset.set as keyof typeof SWITCH; settings.set({ [k]: !settings[k] }); }); on('[data-bind]', (b) => this.wait(this.waiting === b.dataset.bind ? null : (b.dataset.bind as ActionId))); on('[data-account]', () => this.onAccount()); this.cloud(null); on('[data-reset]', () => { settings.resetBindings(); this.wait(null, 'Keys are back where they started'); });
    const r = e.querySelector<HTMLInputElement>('input')!; r.addEventListener('input', () => settings.set({ mouseSensitivity: Number(r.value) }));
    addEventListener('keydown', (v) => { const a = this.waiting; if (!a || !this.open) return; v.preventDefault(); v.stopImmediatePropagation(); if (v.repeat) return; if (v.code === 'Escape' && a !== 'menu') { this.wait(null, 'Nothing changed'); return; } if (settings.bind(a, v.code)) this.wait(null, `${NAMED[a][0]} is now ${keyName(v.code)}`); else this.note.textContent = `${keyName(v.code)} is kept for menus. Try another`; }, true);
    settings.onChange(() => { this.sync(); this.onChange(); }); this.sync(); root.append(e);
    const ai = new LearnedAISwitch(); ai.onGesture = () => this.onGesture(); mode.el.before(ai.el);
  }
  /** A key is being chosen, which has the keyboard to itself. */ get capturing() { return !!this.waiting; }
  /** Stop waiting for a key. @returns true if it was. */ cancel() { if (!this.waiting) return false; this.wait(null, 'Nothing changed'); return true; }
  private wait(a: ActionId | null, say = '') { this.waiting = a; this.note.textContent = a ? `Press a key for “${NAMED[a][0]}”. Esc cancels` : say; this.sync(); }
  /** Which graphics are on, and anything there is to say about them. */
  graphics(q: Quality, note: string) { const key = q + note; if (key === this.look) return; this.look = key; this.el.querySelectorAll<HTMLElement>('[data-graphics]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.graphics === q))); this.el.querySelector('.set-look small')!.textContent = note || (LOOKS.find((l) => l[0] === q)?.[2] ?? 'Medium'); } private look = '';
  /** Who is signed in, if anyone is. */
  cloud(username: string | null) { const b = this.el.querySelector('[data-account]')!; b.querySelector('b')!.textContent = username ? `Signed in as @${username}` : 'Account & Cloud'; b.querySelector('small')!.textContent = username ? 'Manage Account' : 'Sign in to save & play online'; }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; this.waiting = null; this.note.textContent = ''; if (on) { this.sync(); this.el.querySelector('.sheet-card')!.scrollTop = 0; } this.el.classList.toggle('on', on); this.onToggle(on); }
  /** Say which device the hints are for just now. */
  device(d: Device, name: string) { const t = d === 'gamepad' ? name || 'Controller' : d === 'touch' ? 'Touch' : 'Keyboard and mouse', n = this.el.querySelector<HTMLElement>('.set-live')!; if (n.textContent !== t) { n.textContent = t; this.el.dataset.device = d; } }
  private sync() {
    const e = this.el, S = settings, press = (q: string, k: string, v: string) => e.querySelectorAll<HTMLElement>(q).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[k] === v))); press('[data-preset]', 'preset', S.preset); press('[data-camera]', 'camera', S.cameraDistance); press('[data-microq]', 'microq', S.microQuality);
    e.querySelector('[data-set=invertPitch] small')!.textContent = `Controller left stick: ${S.invertPitch ? 'down climbs, up dives' : 'up climbs, down dives'}${S.simple ? '' : ', for fliers'}`;
    for (const k of ['invertPitch', 'invertY', 'pointerLock', 'vibration', 'minimap', 'goal', 'allHud'] as const) e.querySelector(`[data-set=${k}]`)!.setAttribute('aria-checked', String(S[k])); const r = e.querySelector<HTMLInputElement>('input')!; r.value = String(S.mouseSensitivity); e.querySelector('output')!.textContent = `${S.mouseSensitivity.toFixed(1)}×`;
    const way: Partial<Record<ActionId, string>> = { up: S.flight ? '↓' : '↑', down: S.flight ? '↑' : '↓', left: '←', right: '→' }; for (const a of ACTIONS) if (way[a]) e.querySelector<HTMLElement>(`[data-action=${a}] i`)!.dataset.way = way[a];
    for (const a of ACTIONS) { const b = e.querySelector<HTMLElement>(`[data-bind=${a}]`)!, on = this.waiting === a, k = keyFor(a); b.classList.toggle('waiting', on); b.firstElementChild!.textContent = on ? 'Press a key' : k; b.setAttribute('aria-label', `${NAMED[a][0]}, ${on ? 'press a key' : `${k}. Change`}`); /* Classic keeps these three where version 11 had them */ (b as HTMLButtonElement).disabled = !S.simple && (a === 'rise' || a === 'dive' || a === 'ability'); }
  }
}
