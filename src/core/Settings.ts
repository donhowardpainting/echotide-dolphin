import { isDifficulty, isMode, type Difficulty, type GameMode } from '../survival/Difficulty';

/** How the player likes to play. Kept in this browser, read by the input, the camera, the rumble and every prompt on screen. */
export type Preset = 'simple' | 'classic';
export type CameraDistance = 'close' | 'normal' | 'wide';
/** How much the Micro-Lens draws at once. */ export type MicroQuality = 'low' | 'medium' | 'high';
export const ACTIONS = ['up', 'down', 'left', 'right', 'boost', 'rise', 'dive', 'ability', 'become', 'log', 'menu'] as const;
export type ActionId = (typeof ACTIONS)[number];
export type Bindings = Record<ActionId, string>;
export interface SettingsData { preset: Preset; /** Up on the keys, the mouse, a thumb or the right stick points down. */ invertY: boolean; /** Flight style: a controller's left stick pulled back lifts the nose. Saves from before it existed have no such key, so they get it too. */ invertPitch: boolean; mouseSensitivity: number; cameraDistance: CameraDistance; pointerLock: boolean; vibration: boolean; /** The chart in the corner, and what there is to do next. Until the player says, they are out on a big screen and away on a phone. */ minimap: boolean | null; goal: boolean | null; /** Every button and readout on a phone as well, as it was up to version 13. */ allHud: boolean; microQuality: MicroQuality; /** Explore, where nothing hunts you, or Survival. */ gameMode: GameMode; /** How hard Survival is. */ difficulty: Difficulty; /** One `KeyboardEvent.code` for each action. */ bindings: Bindings }

export const SETTINGS_KEY = 'echotide.settings.v1';
export const SENSITIVITY = { min: 0.4, max: 2.5, step: 0.1 } as const;
export const DEFAULT_BINDINGS: Readonly<Bindings> = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', boost: 'ShiftLeft', rise: 'Space', dive: 'KeyC', ability: 'KeyQ', become: 'KeyE', log: 'KeyG', menu: 'Escape' };
/** Keys that always do the same job as well, unless they have been given another. */
export const SPARE: Readonly<Record<string, ActionId>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'boost', PageUp: 'rise', ControlLeft: 'dive', ControlRight: 'dive', PageDown: 'dive', Escape: 'menu' };
/** Menus and the browser need these. */
export const RESERVED: readonly string[] = ['Enter', 'NumpadEnter', 'Tab', 'Escape', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'ContextMenu', 'F5', 'F11', 'F12'];
const REACH: Record<CameraDistance, number> = { close: 0.8, normal: 1, wide: 1.28 };

const defaults = (): SettingsData => ({ preset: 'simple', invertY: false, invertPitch: true, mouseSensitivity: 1, cameraDistance: 'normal', pointerLock: false, vibration: true, minimap: null, goal: null, allHud: false, microQuality: 'medium', gameMode: 'explore', difficulty: 'normal', bindings: { ...DEFAULT_BINDINGS } });
const isAction = (k: string): k is ActionId => (ACTIONS as readonly string[]).includes(k);
/** Whatever was saved, or asked for, made safe: unknown values fall back to what is there already. */
function clean(raw: unknown, was: SettingsData): SettingsData {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, bool = (k: 'invertY' | 'invertPitch' | 'pointerLock' | 'vibration' | 'allHud') => (typeof r[k] === 'boolean' ? (r[k] as boolean) : was[k]), maybe = (k: 'minimap' | 'goal') => (typeof r[k] === 'boolean' || r[k] === null ? (r[k] as boolean | null) : was[k]), n = r.mouseSensitivity;
  const b = { ...was.bindings }; if (r.bindings && typeof r.bindings === 'object') for (const [k, v] of Object.entries(r.bindings)) if (isAction(k) && typeof v === 'string' && v) b[k] = v;
  return {
    preset: r.preset === 'simple' || r.preset === 'classic' ? r.preset : was.preset, invertY: bool('invertY'), invertPitch: bool('invertPitch'), pointerLock: bool('pointerLock'), vibration: bool('vibration'), minimap: maybe('minimap'), goal: maybe('goal'), allHud: bool('allHud'), microQuality: r.microQuality === 'low' || r.microQuality === 'medium' || r.microQuality === 'high' ? r.microQuality : was.microQuality, gameMode: isMode(r.gameMode) ? r.gameMode : was.gameMode, difficulty: isDifficulty(r.difficulty) ? r.difficulty : was.difficulty,
    mouseSensitivity: typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.min(SENSITIVITY.max, Math.max(SENSITIVITY.min, n)) * 100) / 100 : was.mouseSensitivity,
    cameraDistance: typeof r.cameraDistance === 'string' && Object.hasOwn(REACH, r.cameraDistance) ? (r.cameraDistance as CameraDistance) : was.cameraDistance, bindings: b,
  };
}

export class Settings {
  private d: SettingsData; private readonly subs = new Set<() => void>();
  constructor() { let raw: unknown = null; try { raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null'); } catch { /* private mode, or a damaged save */ } /* before there was a choice to leave open, every save said the map was on, whoever had or had not asked for it */ if (raw && typeof raw === 'object' && !('goal' in raw) && (raw as { minimap?: unknown }).minimap === true) (raw as { minimap: unknown }).minimap = null; this.d = clean(raw, defaults()); }
  /** The screen is being kept clear for a phone. Set by the HUD. */ neat = false;
  get preset() { return this.d.preset; } get simple() { return this.d.preset === 'simple'; } get invertY() { return this.d.invertY; } get invertPitch() { return this.d.invertPitch; } get mouseSensitivity() { return this.d.mouseSensitivity; } get cameraDistance() { return this.d.cameraDistance; } get pointerLock() { return this.d.pointerLock; } get vibration() { return this.d.vibration; } get minimap() { return this.d.minimap ?? !this.neat; } get goal() { return this.d.goal ?? !this.neat; } get allHud() { return this.d.allHud; } get microQuality() { return this.d.microQuality; } get gameMode() { return this.d.gameMode; } get difficulty() { return this.d.difficulty; }
  /** A swimmer climbs when the left stick is pulled down. Classic reads that stick across the picture, so there it never does. */ get flight() { return this.simple && this.d.invertPitch; }
  get bindings(): Readonly<Bindings> { return this.d.bindings; }
  /** How far back the camera stands, compared with where each animal's own rig puts it. */ get reach() { return REACH[this.d.cameraDistance]; }
  get data(): SettingsData { return { ...this.d, bindings: { ...this.d.bindings } }; }
  set(p: Partial<Omit<SettingsData, 'bindings'>> & { bindings?: Partial<Bindings> }) { this.d = clean(p, this.d); try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.d)); } catch { /* private mode */ } for (const f of this.subs) f(); return this.data; }
  onChange(f: () => void) { this.subs.add(f); return () => this.subs.delete(f); }
  /** Give an action a key. If another action had it, the two swap, so nothing is ever left without one. @returns false for a key that is spoken for. */
  bind(a: ActionId, code: string) {
    if (RESERVED.includes(code) && !(a === 'menu' && code === 'Escape')) return false; const b = { ...this.d.bindings }, other = ACTIONS.find((k) => k !== a && b[k] === code); if (other) b[other] = b[a]; b[a] = code; this.set({ bindings: b }); return true;
  }
  resetBindings() { return this.set({ bindings: { ...DEFAULT_BINDINGS } }); }
  reset() { return this.set(defaults()); }
  /** What a key means, if it means one of these. */
  action(code: string): ActionId | undefined { const b = this.d.bindings; return ACTIONS.find((a) => b[a] === code) ?? SPARE[code]; }
}
export const settings = new Settings();

const NAMES: Record<string, string> = { Space: 'Space', Escape: 'Esc', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', ControlRight: 'R Ctrl', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', PageUp: 'PgUp', PageDown: 'PgDn', Backspace: 'Bksp', CapsLock: 'Caps', Delete: 'Del', Insert: 'Ins' };
/** What is printed on a key. */
export const keyName = (code: string) => NAMES[code] ?? code.replace(/^(?:Key|Digit)/, '').replace(/^Numpad/, 'Num ');
/** The key an action is on now. In Classic, three of them keep the places they had in version 11. */
export const keyFor = (a: ActionId) => keyName(!settings.simple && a in CLASSIC ? CLASSIC[a]! : settings.bindings[a]);
export const CLASSIC: Partial<Record<ActionId, string>> = { rise: 'KeyT', dive: 'KeyN', ability: 'Space' };
