import './hud.css';
import { ALL_FORMS, FORMS, isFlyer, type FormId } from '../core/forms';
import { ERAS, type EraId } from '../core/eras';
import type { Journal } from '../game/Journal';
import { AbilityBar, type KitModel } from './AbilityBar';
import { Beacons, type BeaconPoint } from './Beacons';
import { CountryPicker } from './CountryPicker';
import { ABILITY_GLYPH as AB, svg } from './glyphs';
import { Deck, GOD_ICON } from './Deck';
import { Feed } from './Feed';
import { Rail } from './Rail';
import type { Chronicle } from '../game/Chronicle';
import { PAD_ICON, PadToast } from './PadToast';
import { padHint, swap, type Glyph, type PadVerbs } from './xbox';
import { MUTATIONS, world, type Mutation } from '../core/WorldState';
import type { WildEvent } from '../creatures/Ecosystem';

const I = {
  flask: svg('<path d="M9.500 3v6L4.500 18a2 2 0 0 0 1.800 3h11.400a2 2 0 0 0 1.800-3l-5-9V3M8 3h8M7 15h10"/><path d="M10.500 18h.010M13.500 17.500h.010"/>'),
  sound: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'), mute: svg('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="m16 9.500 5 5M21 9.500l-5 5"/>'),
  globe: svg('<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c-5.500 5-5.500 12 0 17M12 3.500c5.500 5 5.500 12 0 17"/>'), more: svg('<path d="M6 12h.010M12 12h.010M18 12h.010" stroke-width="3"/>'), flip: svg('<path d="M4 14a8 8 0 1 1 3 5.500"/><path d="M3 10l1 4.500L8.500 13M12 9.500v5M9.500 12h5"/>'),
  dash: svg('<path d="m11 5 7 7-7 7"/><path d="M3 8h6M2 12h9M3 16h6"/>'),
  book: svg('<path d="M5 4.500h9.500a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h9.500M8.500 8h5"/>'), become: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2.600"/>'),
  bite: svg('<path d="M3 9c2-4 5.500-6 9-6s7 2 9 6l-3-.5-1.500 3-2.500-3.200-2 3.200-2-3.200-2.500 3.200L6 8.500zM3 15c2 4 5.500 6 9 6s7-2 9-6l-3 .5-1.500-3-2.500 3.200-2-3.200-2 3.200-2.500-3.200L6 15.500z"/>'),
};
export interface Reticle { x: number; y: number; r: number; label: string; key: string; touch: string; kind: 'become' | 'dive' | 'beacon'; /** Metres, for creatures. */ dist?: string; /** Nothing of it may pass this x. */ edge?: number }
export interface HudFrame { form: FormId; log: number; ret: Reticle | null; journal: Journal; touch: boolean; busy: boolean; depth: string; /** When this one is not the size its kind usually is. */ size?: string; name: string; /** Ability slot while a leap is in progress. */ flip: boolean; leaper: boolean; /** Recharge 0..1, or null where there is nothing to dash through. */ dash: { charge: number; on: boolean } | null; beacons: BeaconPoint[] | null; /** What F is called for a body with a bite, and whether it is ready. */ strike: { label: string; ready: boolean } | null; /** The abilities, for a body that has them. */ kit: KitModel | null; /** An opening is there to be taken: Y alone becomes it. */ seize: boolean; /** Stamina 0..1, or null outside the sea. */ vigor: number | null; event: WildEvent | null; era: EraId; chronicle: Chronicle; /** What this coast calls each form. */ nameOf(f: FormId): string }

export class HUD {
  readonly root = document.getElementById('hud')!; private $: Record<string, HTMLElement> = {}; private last: Record<string, string> = {}; private tT = 0; private timer = 0;
  onMute = () => {}; onAbility = () => {}; onBecome = () => {}; onDive = () => {}; onRise = () => {}; onBoost = (_: boolean) => {}; onDash = () => {}; onStrike = () => {}; onGesture = () => {}; onLab = () => {}; readonly world: CountryPicker; readonly beacons: Beacons; readonly rail: Rail; readonly feed: Feed; private trickT = 0; private tagKey = ''; private tagHalf = 60;
  readonly bar: AbilityBar; private foot = 0; readonly deck: Deck; onGod = () => {}; onWhistle = () => {}; private hold = 0; onPadMap = () => {}; readonly notice: PadToast; /** What the buttons do for this body while a controller is in hand; null for the keyboard. */ verbs: PadVerbs | null = null;
  constructor() {
    this.root.innerHTML = `
      <div class="top"><header class="id"><h1 data-k="name"></h1><p><b data-k="size"></b><span data-k="depth"></span><em class="rank-title" data-k="title"></em></p><p class="meter" data-k="meter"><span>Dash</span><i><u></u></i></p></header>
      <div class="tr"><button class="globe" data-k="globe" aria-label="Travel to another country or era" aria-expanded="false">${I.globe}<span data-k="country"></span><kbd data-pad="right">C</kbd></button><div class="tray" data-k="tray"><button class="lab-btn" id="lab-btn" data-k="lab" aria-label="Open the Creature Lab">${I.flask}<span>Lab</span><kbd>L</kbd></button><button class="score" data-k="score" aria-expanded="false" aria-label="Discovery journal"><span data-k="pts">0</span>${I.book}</button><button class="ic" data-k="mute" aria-label="Mute sound" aria-pressed="false">${I.sound}</button><button class="ic god-btn" data-k="god" aria-label="God mode" title="God mode (&#96;)" aria-pressed="false">${GOD_ICON}</button><button class="ic pad-btn" data-k="padBtn" aria-label="Controller map" title="Controller map">${PAD_ICON}</button></div><button class="more" data-k="more" aria-label="Lab, journal and sound" aria-expanded="false">${I.more}</button></div></div>
      <button class="ret" data-k="ret"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M2 24V2h22M76 2h22v22M98 76v22H76M24 98H2V76" vector-effect="non-scaling-stroke"/></svg><span class="tag"><kbd data-k="rk"></kbd><span data-k="rl"></span><i data-k="rd"></i></span></button>
      <p class="trick" data-k="trick" role="status"></p><p class="toast" data-k="toast" role="status"></p>
      <div class="dock"><div class="side" data-k="side"><p class="hint" data-k="hint"></p></div></div><p class="thint" data-k="thint"><span data-k="thL"></span><span data-k="thR"></span></p>
      <section class="book" data-k="book" aria-label="Discovery journal"></section>
      <div class="pad"><button class="act" data-k="act"></button><button class="dsh" data-k="dsh" aria-label="Dash. Hold for speed">${I.dash}<span data-k="dshT">Dash</span></button><button class="stk" data-k="stk">${I.bite}<span data-k="stkT"></span></button><button class="bec" data-k="bec">${I.become}<span data-k="becT"></span></button></div>
      <div class="stick" data-k="stick"><b></b></div><div class="rest" data-k="rest"><b></b></div>`;
    this.beacons = new Beacons(this.root); this.world = new CountryPicker(this.root); this.feed = new Feed(this.root, this.root.querySelector('.id')!); this.deck = new Deck(this.root); this.deck.onGesture = () => this.onGesture(); this.rail = new Rail(this.root); this.root.querySelector('.tr')!.append(this.rail.pill); this.world.onGesture = this.beacons.onGesture = this.rail.onGesture = this.feed.onGesture = () => this.onGesture(); this.rail.onOpen = () => { this.toggleBook(false); this.tray(false); if (this.world.open) this.world.toggle(false); }; this.world.onToggle = (on) => { this.$.globe.setAttribute('aria-expanded', String(on)); this.root.classList.toggle('picking', on); if (on) { this.toggleBook(false); this.tray(false); this.rail.shut(); } };
    this.bar = new AbilityBar(this.root.querySelector('.side')!); this.bar.onGesture = () => this.onGesture(); const low = () => { this.foot = 0; }; new ResizeObserver(low).observe(this.root.querySelector('.side')!); addEventListener('resize', low); this.notice = new PadToast(this.root); this.root.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => (this.$[e.dataset.k!] = e));
    const tap = (k: string, f: () => void) => { const e = this.$[k]; e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); this.onGesture(); f(); }); e.addEventListener('click', (ev) => { if (ev.detail === 0) { this.onGesture(); f(); } }); };
    tap('globe', () => this.world.toggle()); tap('more', () => this.tray()); this.$.lab.addEventListener('click', () => { this.onGesture(); this.$.lab.blur(); this.tray(false); this.onLab(); }); tap('mute', () => this.onMute()); this.$.god.addEventListener('click', () => { this.onGesture(); this.$.god.blur(); this.tray(false); this.onGod(); }); this.$.padBtn.addEventListener('click', () => { this.onGesture(); this.$.padBtn.blur(); this.tray(false); this.onPadMap(); }); /* A press is the ability; keep a thumb on it and it becomes the long call. */ tap('act', () => { this.onAbility(); clearTimeout(this.hold); this.hold = window.setTimeout(() => { this.hold = 0; this.onWhistle(); }, 480); }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => clearTimeout(this.hold), true); tap('stk', () => this.onStrike()); tap('bec', () => this.onBecome()); tap('ret', () => this.onBecome()); tap('score', () => { this.tray(false); this.toggleBook(); }); this.rail.onRise = () => this.onRise(); this.rail.onDive = () => this.onDive(); addEventListener('pointerdown', (e) => { if (this.root.classList.contains('trayed') && !(e.target as Element).closest?.('.tray, .more')) this.tray(false); }, true);
    /* One button: a tap dashes, a hold keeps the speed up, two quick taps breach. */ const b = this.$.dsh; b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.onGesture(); this.onBoost(true); b.classList.add('down'); try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => { this.onBoost(false); b.classList.remove('down'); });
  }
  private set(k: string, v: string, html = false) { if (this.last[k] === v) return false; this.last[k] = v; if (html) this.$[k].innerHTML = v; else this.$[k].textContent = v; return true; }
  /** Show Xbox buttons in place of keys, or the keys again. */
  device(pad: boolean) { this.root.classList.toggle('xbox', pad); for (const k of this.root.querySelectorAll<HTMLElement>('kbd[data-pad]')) swap(k, pad ? (k.dataset.pad as Glyph) : null); if (!pad) swap(this.$.rk, null); this.last.rk = this.tagKey = ''; }
  private padLine() { if (!this.verbs) return false; this.set('hint', padHint(this.verbs), true); return true; }
  get reading() { return this.root.classList.contains('reading'); } get trayed() { return this.root.classList.contains('trayed'); }
  muted(m: boolean) { this.$.mute.innerHTML = m ? I.mute : I.sound; this.$.mute.title = m ? 'Sound is off (M)' : 'Sound is on (M)'; this.$.mute.setAttribute('aria-pressed', String(m)); }
  toast(t: string, sub = '', big = false) { const e = this.$.toast; e.innerHTML = ''; const b = document.createElement('b'); b.textContent = t; e.append(b); if (sub) { const s = document.createElement('span'); s.textContent = sub; e.append(s); } e.classList.toggle('big', big); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(this.timer); this.timer = window.setTimeout(() => e.classList.remove('on'), big ? 3600 : 2300); }
  /** A message is still up. */ get speaking() { return this.$.toast.classList.contains('on') || this.$.trick.classList.contains('on'); } /** The title you have chosen to wear. */ title(t: string) { this.set('title', t); }
  clearToast() { clearTimeout(this.timer); this.$.toast.classList.remove('on'); }
  /** The celebratory badge. `hold` keeps it up while the world is frozen for review. */
  trick(t: string, sub = '', hold = false) { const e = this.$.trick; e.innerHTML = ''; const b = document.createElement('b'); b.textContent = `${t}!`; e.append(b); if (sub) { const s = document.createElement('span'); s.textContent = sub; e.append(s); } e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(this.trickT); if (!hold) this.trickT = window.setTimeout(() => e.classList.remove('on'), 1250); }
  clearTrick() { clearTimeout(this.trickT); this.$.trick.classList.remove('on'); }
  /** Where the hints and the abilities begin, measured up from the bottom of the window. */
  get floor() { if (!this.foot) { const b = this.$.side.getBoundingClientRect(); this.foot = b.height ? innerHeight - b.top + 12 : 24; } return this.foot; }
  /** Slide the label sideways so it never runs under the rail or off the screen; the brackets stay on the animal. */
  private placeTag(r: Reticle) {
    const key = r.label + (r.dist ?? '').length; if (key !== this.tagKey) { this.tagKey = key; this.tagHalf = (this.$.rl.parentElement as HTMLElement).offsetWidth / 2; }
    const half = this.tagHalf, nudge = Math.max(12 + half - r.x, Math.min(0, (r.edge ?? innerWidth - 12) - half - r.x)); if (this.last.nudge !== (this.last.nudge = `${nudge.toFixed(0)}px`)) this.$.ret.style.setProperty('--nudge', this.last.nudge);
    /* and up into the frame when the animal fills the view, clear of the keys and abilities */ const lift = Math.min(0, innerHeight - (this.root.classList.contains('touch') ? 0 : this.floor) - (r.y + r.r + 46)); if (this.last.lift !== (this.last.lift = `${lift.toFixed(0)}px`)) this.$.ret.style.setProperty('--lift', this.last.lift);
  }
  /** The travel button names where, or when, you are. */
  place(era: EraId, coast: string) { this.set('country', era === 'modern-ocean' ? coast : ERAS[era].short); if (this.last.era !== era) { this.last.era = era; this.world.era(era); } }
  god(on: boolean) { if (this.last.god === String(on)) return; this.last.god = String(on); this.$.god.setAttribute('aria-pressed', String(on)); this.tT = 0; }
  /** Progress in the field guide for the current species. */
  guide(n: { done: number; of: number }, fresh: boolean) { this.rail.guide(n.done, n.of, fresh); }
  country(id: Parameters<CountryPicker['current']>[0], name: string) { this.set('country', name); this.world.current(id); }
  /** What the controls do for this body. Desktop reads along the bottom; touch gets two short labels beside the thumbs. */
  hint(form: FormId, touch: boolean, on: boolean, sea: boolean, strike: string | null) {
    this.$.hint.classList.toggle('on', on && !touch); this.$.thint.classList.toggle('on', on && touch && sea); if (!on || this.padLine()) return; const f = FORMS[form], ab = f.ability.toLowerCase(), k = (a: string, b: string) => `<span><kbd>${a}</kbd>${b}</span>`, leaps = ['dolphin', 'orca', 'whale', 'manta'].includes(form), fly = isFlyer(form), walks = form === 'crab';
    const row = !sea ? k('WASD', f.move) + k('Shift', 'faster').replace('<span', '<span class="lo"') + k('Space', ab)
      : k('WASD', f.move) + (fly ? '' : k('Drag', walks ? 'look around' : 'look and aim') + (walks ? '' : k(strike ? 'N T' : 'N F', 'dive, rise'))) + (strike ? k('F', `${strike.toLowerCase()}, or dash into prey`) : '') + k('Shift', walks ? 'dash, hold to run' : 'dash, hold for speed') + k('Space', `dash + ${ab}${leaps ? ', flip in air' : ''}`) + (leaps ? k('Shift ×2', 'breach') : '') + k('E', 'become');
    this.set('hint', row + (f.in ? k('Z', 'smaller') : '') + (f.out ? k('X', 'larger') : ''), true); this.set('thL', `Thumb here to ${f.move}`); this.set('thR', strike ? 'Drag to look' : fly ? 'Drag here to turn' : walks ? 'Drag here to look' : 'Drag here to look, dive, rise');
  }
  /** The same line for a body in another era. */
  land(form: FormId, touch: boolean, on: boolean, strike: string | null, foot: boolean, fly: boolean) {
    this.$.hint.classList.toggle('on', on && !touch); this.$.thint.classList.toggle('on', on && touch); if (!on || this.padLine()) return; const f = FORMS[form], k = (a: string, b: string) => `<span><kbd>${a}</kbd>${b}</span>`, bat = form === 'bat';
    this.set('hint', k('WASD', f.move) + (fly ? '' : k('Drag', 'look')) + (strike ? k('F', strike.toLowerCase()) : '') + (foot ? k('N', 'stalk low') : bat ? '' : k('N T', 'dive, rise')) + k('Shift', foot ? 'dash, hold to run' : 'dash, hold for speed') + k(bat ? 'Space F N' : 'Space', f.ability.toLowerCase()) + k('E', 'become') + k('I', 'field guide'), true);
    this.set('thL', form === 'lion' ? 'Gentle thumb stalks' : `Thumb here to ${f.move}`); this.set('thR', fly ? 'Drag here to turn' : 'Drag to look');
  }
  /** Recharge, drawn as a ring on the button and a bar under the name. */
  private dash(d: HudFrame['dash']) {
    const k = d ? d.charge.toFixed(2) : 'off'; if (this.last.dash === k) return; this.last.dash = k; this.root.classList.toggle('nodash', !d); if (!d) return; const ready = d.charge >= 1;
    for (const n of ['dsh', 'meter']) { this.$[n].style.setProperty('--c', k); this.$[n].classList.toggle('ready', ready); }
  }
  /** The small menu that holds the quieter buttons on a phone. */
  tray(on = !this.root.classList.contains('trayed')) { this.root.classList.toggle('trayed', on); this.$.more.setAttribute('aria-expanded', String(on)); }
  toggleBook(force?: boolean) { const on = this.$.book.classList.toggle('on', force); this.root.classList.toggle('reading', on); if (on) this.rail.shut(); this.$.score.setAttribute('aria-expanded', String(on)); this.tT = 0; }
  frame(f: HudFrame, dt: number) {
    const F = FORMS[f.form], $ = this.$, c = this.root.classList; c.toggle('touch', f.touch); c.toggle('busy', f.busy); if (this.set('name', f.name)) { $.name.classList.remove('in'); void $.name.offsetWidth; $.name.classList.add('in'); } this.set('size', f.size ?? F.scale); this.set('depth', f.depth); this.set('pts', f.journal.score.toLocaleString('en'));
    const ab = f.flip ? 'flip' : f.form; if (this.last.ab !== ab) { this.last.ab = ab; const label = f.flip ? 'Flip!' : F.ability; $.act.innerHTML = `${f.flip ? I.flip : svg(AB[f.form])}<span>${label}</span>`; $.act.setAttribute('aria-label', label); $.act.classList.toggle('flip', f.flip); } this.set('dshT', f.dash ? 'Dash' : 'Boost'); $.dsh.classList.toggle('leaper', f.leaper); this.beacons.frame(f.beacons); this.dash(f.dash); this.feed.frame(f.event, f.vigor, f.chronicle, dt); this.rail.frame({ form: f.form, era: f.era, lived: f.journal.history, chain: f.journal.chain, log: f.log, touch: f.touch, busy: f.busy, nameOf: f.nameOf });
    c.toggle('nokit', !f.kit); this.bar.frame(f.kit); c.toggle('hunter', !!f.strike && !f.flip); if (f.strike) { this.set('stkT', f.strike.label); $.stk.setAttribute('aria-label', f.strike.label); $.stk.classList.toggle('spent', !f.strike.ready); }
    const r = f.ret, box = !!r && r.kind !== 'beacon'; $.ret.classList.toggle('on', box); $.ret.style.pointerEvents = box ? 'auto' : 'none'; $.bec.classList.toggle('on', !!r); if (r) { $.ret.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)`; const s = `${(r.r * 2).toFixed(0)}px`; $.ret.style.width = $.ret.style.height = s; $.ret.style.margin = `${-r.r}px 0 0 ${-r.r}px`; if (this.verbs) { const g: Glyph = r.key === 'E' ? 'Y' : 'down'; this.$.rk.parentElement!.classList.toggle('chord', g === 'Y' && !!this.verbs.kit && !f.seize); if (this.last.rk !== g) { this.last.rk = g; swap(this.$.rk, g); } } else this.set('rk', r.key); this.set('rl', r.label); this.set('rd', r.dist ?? ''); this.placeTag(r); this.set('becT', r.touch); $.ret.setAttribute('aria-label', r.label); }
    this.tT -= dt; if (this.tT < 0 && $.book.classList.contains('on')) { this.tT = 0.4; const j = f.journal; this.set('book', `<h2>Journal</h2><dl><div><dt>Creatures become</dt><dd>${j.possessed}</dd></div><div><dt>Breaches</dt><dd>${j.breaches}</dd></div><div><dt>Tricks landed</dt><dd>${j.tricks}</dd></div><div><dt>Coasts visited</dt><dd>${j.countries.size} of 5</dd></div><div><dt>Highest leap</dt><dd>${j.bestLeap.toFixed(1)} m</dd></div><div><dt>Arches threaded</dt><dd>${j.arches}</dd></div><div><dt>Longest resonance</dt><dd>${j.bestChain} of 7 scales</dd></div><div><dt>Personal best</dt><dd>${j.best.toLocaleString('en')}</dd></div></dl><h3>Mutations, ${world.earned.size} of 4</h3><ul class="muts">${(Object.keys(MUTATIONS) as Mutation[]).map((m) => `<li class="${world.has(m) ? 'on' : ''}"><b>${MUTATIONS[m].name}</b><small>${world.has(m) ? MUTATIONS[m].does : MUTATIONS[m].how}</small></li>`).join('')}</ul><h3>Forms inhabited, ${j.forms.size} of ${ALL_FORMS.length}</h3><ul>${ALL_FORMS.map((a) => `<li class="${j.forms.has(a) ? 'on' : ''}">${FORMS[a].name}</li>`).join('')}</ul>`, true); }
  }
  stick(x: number, y: number, dx: number, dy: number, on: boolean) { const s = this.$.stick; s.style.display = on ? 'block' : 'none'; this.$.rest.style.opacity = on ? '0' : ''; if (!on) return; s.style.left = `${x}px`; s.style.top = `${y}px`; (s.firstElementChild as HTMLElement).style.transform = `translate(${dx * 40}px, ${dy * 40}px)`; }
}
