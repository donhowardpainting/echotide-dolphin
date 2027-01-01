import './hud.css';
import type { Medium } from '../core/Input';
import type { Device } from '../core/Pad';
import { keyFor, settings } from '../core/Settings';
import { ALL_FORMS, FORMS, type FormId } from '../core/forms';
import type { EraId } from '../core/eras';
import type { Journal } from '../game/Journal';
import { AbilityBar, type KitModel } from './AbilityBar';
import { Beacons, type BeaconPoint } from './Beacons';
import { CountryPicker } from './CountryPicker';
import { ABILITY_GLYPH as AB, svg } from './glyphs';
import { Deck } from './Deck';
import { Feed } from './Feed';
import { Rail } from './Rail';
import type { Chronicle } from '../game/Chronicle';
import { PadToast } from './PadToast';
import { padHint, swap, type Glyph, type PadVerbs } from './xbox';
import { MUTATIONS, world, type Mutation } from '../core/WorldState';
import { AnimalHud } from './AnimalHud';
import type { WildEvent } from '../creatures/Ecosystem';

const I = {
  menu: svg('<path d="M5 7h14M5 12h14M5 17h14"/>'), flip: svg('<path d="M4 14a8 8 0 1 1 3 5.500"/><path d="M3 10l1 4.500L8.500 13M12 9.500v5M9.500 12h5"/>'),
  dash: svg('<path d="m11 5 7 7-7 7"/><path d="M3 8h6M2 12h9M3 16h6"/>'),
  book: svg('<path d="M5 4.500h9.500a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9.500M8.500 8h5"/>'), become: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2.600"/>'),
  bite: svg('<path d="M3 9c2-4 5.500-6 9-6s7 2 9 6l-3-.5-1.500 3-2.500-3.200-2 3.200-2-3.200-2.500 3.200L6 8.500zM3 15c2 4 5.500 6 9 6s7-2 9-6l-3 .5-1.500-3-2.500 3.200-2-3.200-2 3.200-2.500-3.200L6 15.500z"/>'),
};
/** What the label on an animal must keep clear of. */ const TAKEN = '.id, .tr, #online-pill, .cf-line.on, .cf-zoom, .crest button, #region-pill, #sonar-btn, #depth-meter, #sonar-readout, #discovery-toast, #minimap, .sv, .sv-threat, .camo.on, .morph.on';
export interface Reticle { x: number; y: number; r: number; label: string; key: string; touch: string; kind: 'become' | 'dive' | 'beacon'; /** Metres, for creatures. */ dist?: string; /** Nothing of it may pass this x. */ edge?: number; /** Where your own body is on the screen: no label goes over it. */ mine?: { x: number; y: number; w: number; h: number } }
export interface HudFrame { form: FormId; log: number; ret: Reticle | null; journal: Journal; touch: boolean; busy: boolean; depth: string; /** When this one is not the size its kind usually is. */ size?: string; name: string; /** The signature, if it is not the one its kind usually has. */ does?: string; /** Ability slot while a leap is in progress. */ flip: boolean; leaper: boolean; /** Recharge 0..1, or null where there is nothing to dash through. */ dash: { charge: number; on: boolean } | null; beacons: BeaconPoint[] | null; /** What F is called for a body with a bite, and whether it is ready. */ strike: { label: string; ready: boolean } | null; /** The abilities, for a body that has them. */ kit: KitModel | null; /** An opening is there to be taken: Y alone becomes it. */ seize: boolean; /** Stamina 0..1, or null outside the sea. */ vigor: number | null; event: WildEvent | null; era: EraId; chronicle: Chronicle; /** What this coast calls each form. */ nameOf(f: FormId): string }

/** A phone or a tablet, whatever is in hand just now. */ const COARSE = matchMedia('(pointer: coarse)');

export class HUD {
  readonly root = document.getElementById('hud')!; private $: Record<string, HTMLElement> = {}; private last: Record<string, string> = {}; private tT = 0; private timer = 0;
  onMute = () => {}; onAbility = () => {}; onBecome = () => {}; onReticle = (_: PointerEvent) => {}; onDive = () => {}; onRise = () => {}; onBoost = (_: boolean) => {}; onDash = () => {}; onStrike = () => {}; onGesture = () => {}; onMenu = () => {}; readonly world: CountryPicker; readonly beacons: Beacons; readonly rail: Rail; readonly feed: Feed; private trickT = 0; private tagKey = ''; private tagHalf = 60; private tagHigh = 32; private tagSide = 0; private taken: DOMRect[] = []; private takenT = 0;
  readonly bar: AbilityBar; private foot = 0; readonly deck: Deck; /** Air, growing up, camouflage, and the animal button. */ readonly animals: AnimalHud; onWhistle = () => {}; private hold = 0; readonly notice: PadToast; /** What the buttons do for this body while a controller is in hand; null for the keyboard. */ verbs: PadVerbs | null = null;
  constructor() {
    this.root.innerHTML = `
      <div class="top"><header class="id"><h1 data-k="name"></h1><p><b data-k="size"></b><span data-k="depth"></span><em class="rank-title" data-k="title"></em></p><p class="meter" data-k="meter"><span>Dash</span><i><u></u></i></p></header>
      <div class="tr"><button class="menu-btn" id="menu-btn" data-k="menu" aria-label="Menu" aria-haspopup="dialog">${I.menu}<span>Menu</span><u data-k="news"></u></button></div></div>
      <button class="ret" data-k="ret"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M2 24V2h22M76 2h22v22M98 76v22H76M24 98H2V76" vector-effect="non-scaling-stroke"/></svg><span class="tag"><kbd data-k="rk"></kbd><span data-k="rl"></span><i data-k="rd"></i></span></button>
      <p class="trick" data-k="trick" role="status"></p><p class="toast" data-k="toast" role="status"></p>
      <div class="dock"><div class="side" data-k="side"><p class="hint" id="controls-bar" data-k="hint" aria-label="Controls"></p></div></div><p class="thint" data-k="thint"><span data-k="thL"></span><span data-k="thR"></span></p>
      <section class="book" data-k="book" aria-label="Discovery journal"></section>
      <div class="pad"><button class="act" data-k="act"></button><button class="dsh" data-k="dsh" aria-label="Dash. Hold for speed">${I.dash}<span data-k="dshT">Dash</span></button><button class="stk" data-k="stk">${I.bite}<span data-k="stkT"></span></button><button class="bec" data-k="bec">${I.become}<span data-k="becT"></span></button></div>
      <div class="stick" data-k="stick"><b></b></div><div class="rest" data-k="rest"><b></b></div>`;
    this.beacons = new Beacons(this.root); this.world = new CountryPicker(this.root); this.feed = new Feed(this.root, this.root.querySelector('.id')!); this.deck = new Deck(this.root); this.deck.onGesture = () => this.onGesture(); this.rail = new Rail(this.root); this.root.querySelector('.tr')!.append(this.rail.pill); this.world.onGesture = this.beacons.onGesture = this.rail.onGesture = this.feed.onGesture = () => this.onGesture(); this.rail.onOpen = () => { this.toggleBook(false); if (this.world.open) this.world.toggle(false); }; this.world.onToggle = (on) => { this.root.classList.toggle('picking', on); if (on) { this.toggleBook(false); this.rail.shut(); } };
    this.bar = new AbilityBar(this.root.querySelector('.side')!); this.bar.onGesture = () => this.onGesture(); const low = () => { this.foot = 0; }; new ResizeObserver(low).observe(this.root.querySelector('.side')!); addEventListener('resize', low); this.notice = new PadToast(this.root); this.root.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => (this.$[e.dataset.k!] = e));
    this.animals = new AnimalHud(this.root); const tap = (k: string, f: () => void) => { const e = this.$[k]; e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); this.onGesture(); f(); }); e.addEventListener('click', (ev) => { if (ev.detail === 0) { this.onGesture(); f(); } }); };
this.$.menu.addEventListener('click', () => { this.onGesture(); this.$.menu.blur(); this.onMenu(); }); addEventListener('keydown', () => (this.keyed = true), true); addEventListener('pointerdown', () => (this.keyed = false), true); /* A press is the ability; keep a thumb on it and it becomes the long call. */ tap('act', () => { this.onAbility(); clearTimeout(this.hold); this.hold = window.setTimeout(() => { this.hold = 0; this.onWhistle(); }, 480); }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => clearTimeout(this.hold), true); tap('stk', () => this.onStrike()); tap('bec', () => this.onBecome()); /* The reticle floats where a drag is likely to begin, so it leaves presses to whatever is behind it. */ this.$.ret.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.keyed = false; this.onReticle(e); }); this.$.ret.addEventListener('click', (e) => { if (e.detail === 0) { this.onGesture(); this.onBecome(); } }); this.rail.onRise = () => this.onRise(); this.rail.onDive = () => this.onDive();
    /* One button: a tap dashes, a hold keeps the speed up, two quick taps breach. */ const b = this.$.dsh; b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.onGesture(); this.onBoost(true); b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => { this.onBoost(false); b.classList.remove('down'); });
  }
  private set(k: string, v: string, html = false) { if (this.last[k] === v) return false; this.last[k] = v; if (html) this.$[k].innerHTML = v; else this.$[k].textContent = v; return true; }
  /** Show Xbox buttons in place of keys, or the keys again. */
  device(kind: Device) { const pad = kind === 'gamepad'; this.root.classList.toggle('xbox', pad); for (const k of this.root.querySelectorAll<HTMLElement>('kbd[data-pad]')) swap(k, pad ? (k.dataset.pad as Glyph) : null); if (!pad) swap(this.$.rk, null); this.last.rk = this.tagKey = ''; this.root.dataset.device = kind; }
  private padLine() { if (!this.verbs) return false; this.set('hint', padHint(this.verbs), true); return true; }
  get reading() { return this.root.classList.contains('reading'); } get book() { return this.$.book; }
  /** The menu has something in it that has not been seen. */ fresh(on: boolean) { this.$.news.classList.toggle('on', on); } private keyed = false;
  toast(t: string, sub = '', big = false) { const e = this.$.toast; e.innerHTML = ''; const b = document.createElement('b'); b.textContent = t; e.append(b); if (sub) { const s = document.createElement('span'); s.textContent = sub; e.append(s); } e.classList.toggle('big', big); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(this.timer); this.timer = window.setTimeout(() => e.classList.remove('on'), big ? 3600 : 2300); }
  /** A message is still up. */ get speaking() { return this.$.toast.classList.contains('on') || this.$.trick.classList.contains('on'); } /** The title you have chosen to wear. */ title(t: string) { this.set('title', t); }
  metamorphosis(name: string, line: string, n: number, of: number, blurb = '') { this.clearToast(); this.animals.metamorphosis(name, line, n, of, blurb); }
  /** Where the message is, for whatever goes round it. */ get said() { return this.$.toast; }
  /** It has just been saved, by itself: a ring round the way to the saves, and no words. */ kept() { const m = this.$.menu; m.classList.remove('kept'); void m.offsetWidth; m.classList.add('kept'); }
  clearToast() { clearTimeout(this.timer); this.$.toast.classList.remove('on'); }
  /** The celebratory badge. `hold` keeps it up while the world is frozen for review. */
  trick(t: string, sub = '', hold = false) { const e = this.$.trick; e.innerHTML = ''; const b = document.createElement('b'); b.textContent = `${t}!`; e.append(b); if (sub) { const s = document.createElement('span'); s.textContent = sub; e.append(s); } e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(this.trickT); if (!hold) this.trickT = window.setTimeout(() => e.classList.remove('on'), 1250); }
  clearTrick() { clearTimeout(this.trickT); this.$.trick.classList.remove('on'); }
  /** Where the hints and the abilities begin, measured up from the bottom of the window. */
  get floor() { if (!this.foot) { const b = this.$.side.getBoundingClientRect(); this.foot = b.height ? innerHeight - b.top + 12 : 24; } return this.foot; }
  private mapBox: DOMRect | null = null; private mapT = -1e9;
  /** Whether this place is under the minimap, where a frame round an animal would only be in the way. */
  covered(x: number, y: number, r = 12) { const now = performance.now(); if (now - this.mapT > 400) { this.mapT = now; const e = this.root.querySelector('#minimap'); this.mapBox = e?.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ? e.getBoundingClientRect() : null; } const b = this.mapBox; return !!b && b.width > 1 && x > b.left - r && x < b.right + r && y > b.top - r && y < b.bottom + r; }
  /** Slide the label sideways so it never runs under the rail or off the screen; the brackets stay on the animal. */
  private placeTag(r: Reticle) {
    const key = r.label + (r.dist ?? '').length; if (key !== this.tagKey) { this.tagKey = key; const t = this.$.rl.parentElement as HTMLElement; this.tagHalf = t.offsetWidth / 2; this.tagHigh = t.offsetHeight; }
    const half = this.tagHalf, high = this.tagHigh, end = r.edge ?? innerWidth - 12, slide = Math.max(12 + half - r.x, Math.min(0, end - half - r.x));
    /* and up into the frame when the animal fills the view, clear of the keys and abilities */ const lift = Math.min(0, innerHeight - (this.root.classList.contains('touch') ? 0 : this.floor) - (r.y + r.r + 46));
    /* Below the frame if there is room, then beside it, then above; where the rest of the HUD leaves none, the label goes and the frame stays. */ const now = performance.now(); if (now - this.takenT > 300) { this.takenT = now; this.taken = [...this.root.querySelectorAll(TAKEN)].filter((e) => e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true).map((e) => e.getBoundingClientRect()).filter((b) => b.width > 1); }
    const aside = r.r + 10 + half, level = -(r.r + 12 + high / 2), spots = [[slide, lift], [-aside, level], [aside, level], [slide, -(r.r * 2 + 22 + high)]], clear = ([dx, dy]: number[], gap: number) => { const x = r.x + dx, y = r.y + r.r + 12 + dy; return x - half >= 8 && x + half <= end + 4 && y >= 8 && !(r.mine && x - half < r.mine.x + r.mine.w && x + half > r.mine.x - r.mine.w && y < r.mine.y + r.mine.h && y + high > r.mine.y - r.mine.h) && !this.taken.some((b) => x - half < b.right + gap && x + half > b.left - gap && y < b.bottom + gap && y + high > b.top - gap); };
    const side = this.tagSide > 0 && !clear(spots[0], 14) && clear(spots[this.tagSide], 4) ? this.tagSide : spots.findIndex((s) => clear(s, 6)); this.tagSide = side; const [dx, dy] = spots[Math.max(0, side)], lost = side < 0 ? '1' : '';
    if (this.last.lost !== lost) { this.last.lost = lost; this.$.ret.classList.toggle('mute', !!lost); } for (const [k, v] of [['nudge', dx], ['lift', dy]] as const) { const t = `${v.toFixed(0)}px`; if (this.last[k] !== t) this.$.ret.style.setProperty(`--${k}`, (this.last[k] = t)); }
  }
  /** The travel sheet marks where, and when, you are. */
  place(era: EraId) { if (this.last.era !== era) { this.last.era = era; this.world.era(era); } }
  /** Progress in the field guide for the current species. */
  guide(n: { done: number; of: number }, fresh: boolean) { this.rail.guide(n.done, n.of, fresh); }
  country(id: Parameters<CountryPicker['current']>[0]) { this.world.current(id); }
  /** What the controls do for this body, on whichever device was used last. On a big screen the line stays, dimmed once you are under way; elsewhere it goes. */
  controls(o: { form: FormId; touch: boolean; /** Still worth pointing out. */ fresh: boolean; busy: boolean; medium: Medium; strike: string | null; /** Can leave the water. */ leaps: boolean; /** Can crouch, or dig in. */ low: boolean; does?: string }) {
    const H = this.$.hint, on = !o.busy && (o.fresh || !this.root.classList.contains('compact')); H.classList.toggle('on', on && !o.touch); H.classList.toggle('calm', !o.fresh); this.$.thint.classList.toggle('on', !o.busy && o.fresh && o.touch && o.medium !== 'cosmos'); if (!on || this.padLine()) return;
    const f = FORMS[o.form], sig = (o.does ?? f.ability).toLowerCase(), S = settings, M = o.medium, key = (a: string | string[], b: string, lo = false) => `<span${lo ? ' class="lo"' : ''}>${[a].flat().map((t) => `<kbd>${t}</kbd>`).join('')}${b}</span>`, K = keyFor, all = [K('up'), K('left'), K('down'), K('right')], end = key(K('become'), 'become') + key(K('log'), 'log', true) + key(K('menu'), 'menu'), free = M === 'swim' || M === 'air';
    if (M === 'cosmos') this.set('hint', key(all, f.move) + key(K('boost'), 'faster', true) + key(S.simple ? K('rise') : K('ability'), f.ability.toLowerCase()) + (f.in ? key('Z', 'smaller') : '') + (f.out ? key('X', 'larger') : '') + key(K('menu'), 'menu'), true);
    else if (S.simple && free) this.set('hint', key([K('up'), K('down')], S.invertY ? 'down, up' : 'up, down') + key([K('left'), K('right')], 'turn') + key(K('boost'), 'boost') + key(K('rise'), o.leaps ? 'breach' : M === 'air' ? 'climb' : 'rise') + key(K('dive'), M === 'air' ? 'swoop' : 'dive') + (o.strike ? key('F', o.strike.toLowerCase()) : '') + end, true);
    else if (S.simple) this.set('hint', key([K('up'), K('down')], 'forward, back') + key([K('left'), K('right')], 'steer') + key(K('boost'), 'run') + key(K('rise'), o.form === 'crab' ? 'swim' : 'jump') + (o.low ? key(K('dive'), o.form === 'crab' ? 'burrow' : 'crouch') : '') + (o.strike ? key('F', o.strike.toLowerCase()) : '') + end, true);
    else this.set('hint', key(all, f.move) + key('Drag', 'look', true) + (M === 'swim' ? key(o.strike ? ['N', 'T'] : ['N', 'F'], 'dive, rise') : o.low && M === 'walk' ? key('N', 'stay low') : '') + (o.strike ? key('F', o.strike.toLowerCase()) : '') + key(K('boost'), 'boost') + key('Space', sig) + end, true);
    this.set('thL', M === 'walk' ? (o.form === 'lion' ? 'Gentle thumb stalks' : `Thumb here to ${f.move}`) : !S.simple ? `Thumb here to ${f.move}` : S.invertY ? 'Thumb down to rise, up to dive' : 'Thumb up to rise, down to dive'); this.set('thR', 'Drag to look');
  }
  /** Recharge, drawn as a ring on the button and a bar under the name. */
  private dash(d: HudFrame['dash']) {
    const k = d ? d.charge.toFixed(2) : 'off'; if (this.last.dash === k) return; this.last.dash = k; this.root.classList.toggle('nodash', !d); if (!d) return; const ready = d.charge >= 1;
    for (const n of ['dsh', 'meter']) { this.$[n].style.setProperty('--c', k); this.$[n].classList.toggle('ready', ready); }
  }
  toggleBook(force?: boolean) { const on = this.$.book.classList.toggle('on', force); this.root.classList.toggle('reading', on); if (on) this.rail.shut(); this.tT = 0; }
  frame(f: HudFrame, dt: number) {
    const F = FORMS[f.form], $ = this.$, c = this.root.classList; /* a phone keeps its screen for the sea: see phone.css */ settings.neat = this.rail.compact && (f.touch || COARSE.matches) && !settings.allHud; c.toggle('neat', settings.neat); c.toggle('nogoal', !settings.goal); c.toggle('touch', f.touch); c.toggle('crab', f.form === 'crab'); c.toggle('busy', f.busy); c.toggle('keyed', this.keyed); if (this.set('name', f.name)) { $.name.classList.toggle('long', f.name.length > 13); $.name.classList.remove('in'); void $.name.offsetWidth; $.name.classList.add('in'); } this.set('size', f.size ?? F.scale); this.set('depth', f.depth);
    const does = f.does ?? F.ability, ab = f.flip ? 'flip' : f.form + does; if (this.last.ab !== ab) { this.last.ab = ab; const label = f.flip ? 'Flip!' : does; $.act.innerHTML = `${f.flip ? I.flip : svg(AB[f.form])}<span>${label}</span>`; $.act.setAttribute('aria-label', label); $.act.classList.toggle('flip', f.flip); } this.set('dshT', f.dash ? 'Dash' : 'Boost'); $.dsh.classList.toggle('leaper', f.leaper); this.beacons.frame(f.beacons); this.dash(f.dash); this.feed.frame(f.event, f.vigor, f.chronicle, dt); this.rail.frame({ form: f.form, era: f.era, lived: f.journal.history, chain: f.journal.chain, log: f.log, touch: f.touch, busy: f.busy, nameOf: f.nameOf });
    c.toggle('nokit', !f.kit); this.bar.frame(f.kit); c.toggle('hunter', !!f.strike && !f.flip); if (f.strike) { this.set('stkT', f.strike.label); $.stk.setAttribute('aria-label', f.strike.label); $.stk.classList.toggle('spent', !f.strike.ready); }
    const r = f.ret, box = !!r && r.kind !== 'beacon'; $.ret.classList.toggle('on', box); $.ret.style.pointerEvents = box ? 'auto' : 'none'; $.bec.classList.toggle('on', !!r); if (r) { $.ret.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)`; const s = `${(r.r * 2).toFixed(0)}px`; $.ret.style.width = $.ret.style.height = s; $.ret.style.margin = `${-r.r}px 0 0 ${-r.r}px`; if (this.verbs) { const g: Glyph = r.key === 'E' ? 'Y' : 'down'; if (this.last.rk !== g) { this.last.rk = g; swap(this.$.rk, g); } } else this.set('rk', r.key === 'E' ? keyFor('become') : r.key); this.set('rl', r.label); this.set('rd', r.dist ?? ''); this.placeTag(r); this.set('becT', r.touch); $.ret.setAttribute('aria-label', r.label); }
    this.tT -= dt; if (this.tT < 0 && $.book.classList.contains('on')) { this.tT = 0.4; const j = f.journal; this.set('book', `<h2>Journal</h2><dl><div><dt>Creatures become</dt><dd>${j.possessed}</dd></div><div><dt>Breaches</dt><dd>${j.breaches}</dd></div><div><dt>Tricks landed</dt><dd>${j.tricks}</dd></div><div><dt>Coasts visited</dt><dd>${j.countries.size} of 5</dd></div><div><dt>Highest leap</dt><dd>${j.bestLeap.toFixed(1)} m</dd></div><div><dt>Arches threaded</dt><dd>${j.arches}</dd></div><div><dt>Longest resonance</dt><dd>${j.bestChain} of 7 scales</dd></div><div><dt>Personal best</dt><dd>${j.best.toLocaleString('en')}</dd></div></dl><h3>Mutations, ${world.earned.size} of 4</h3><ul class="muts">${(Object.keys(MUTATIONS) as Mutation[]).map((m) => `<li class="${world.has(m) ? 'on' : ''}"><b>${MUTATIONS[m].name}</b><small>${world.has(m) ? MUTATIONS[m].does : MUTATIONS[m].how}</small></li>`).join('')}</ul><h3>Forms inhabited, ${j.forms.size} of ${ALL_FORMS.length}</h3><ul>${ALL_FORMS.map((a) => `<li class="${j.forms.has(a) ? 'on' : ''}">${FORMS[a].name}</li>`).join('')}</ul>`, true); }
  }
  stick(x: number, y: number, dx: number, dy: number, on: boolean) { const s = this.$.stick; s.style.display = on ? 'block' : 'none'; this.$.rest.style.opacity = on ? '0' : ''; if (!on) return; s.style.left = `${x}px`; s.style.top = `${y}px`; (s.firstElementChild as HTMLElement).style.transform = `translate(${dx * 40}px, ${dy * 40}px)`; }
}
