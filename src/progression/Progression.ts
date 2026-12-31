import { Vector3 } from 'three';
import { COLLECTIBLES } from '../core/collectibles';
import { ALL_FORMS, CUSTOM, FORMS, isEraWorld, type FormId } from '../core/forms';
import { settings } from '../core/Settings';
import type { Creature } from '../creatures/Creature';
import type { Beast } from '../eras/Beast';
import type { Game } from '../game/Game';
import type { Difficulty } from '../survival/Difficulty';
import { Board } from './Board';
import { CreatureLevels } from './CreatureLevels';
import { Den, denItem, type DenItem } from './den';
import { ProgressStore } from './ProgressStore';
import { BADGES, dailyQuests, dayOf, LADDERS, SKINS, TRAILS, type Gate, type Metric, type Quest, type Unlock } from './quests';
import { growth, harm, might, powerOf, signature, statsAt, TOP_LEVEL, training, wildLevel } from './stats';
import { magic } from '../ui/Magic';

/** Everybody with a level: whatever lives, in any sea or age. Stars, worlds, plankton and atoms are not trained. */
export const TRAINED: readonly FormId[] = ALL_FORMS.filter((f) => FORMS[f].world === 'ocean' || isEraWorld(FORMS[f].world));
/** How fast the wild keeps up with you. */ const PACE: Record<Difficulty, number> = { chill: 0.2, normal: 0.4, apex: 0.65 };
/** For getting away from a strike, on top of what a deed is worth already. */ const ESCAPE = 12;
export interface QuestView { quest: Quest; at: number; ready: boolean; done: boolean; daily: boolean }
interface Word { title: string; line: string; tune: number }

/** Quests, levels, badges, things to wear and a home to put things in. It only listens to the rest of the game, and pays out. */
export class Progression {
  readonly levels = new CreatureLevels(); readonly store = new ProgressStore(); readonly den = new Den(); board!: Board; readonly chip = document.createElement('button');
  private readonly words: Word[] = []; private quiet = 0; private tick = 0; private swum = 0; private readonly was = new Vector3(); private me: object | null = null; private told = new Set<string>(); private last = ''; private today: string | null = null; private booted = false;
  constructor(private readonly g: Game) {}
  /** Once the screen is there to be drawn on. */
  mount() {
    const g = this.g, c = this.chip; c.className = 'lv-chip'; c.id = 'level-chip'; c.innerHTML = '<b></b><i><u></u></i>'; c.title = 'Quests, levels and badges (+)'; c.addEventListener('click', () => { c.blur(); g.input.onGesture(); this.open('quests'); }); g.hud.root.querySelector('.id p')!.append(c);
    this.board = new Board(g.hud.root, this); this.board.onGesture = () => g.input.onGesture(); this.board.onJoy = (n) => { g.audio.chime(n); g.feel('gift'); }; this.board.onToggle = (on) => { g.sheeted(); if (!on) { this.store.flush(); g.focus(); } }; this.den.onChange = () => { this.check(); }; addEventListener('pagehide', () => this.store.flush()); this.boot();
  }
  open(tab: 'quests' | 'creature' | 'badges' | 'collection' | 'den' = 'quests') { this.day(); this.check(); this.board.show(tab); }

  // ------------------------------------------------------------ what the rest of the game tells it
  private get mute() { return this.g.staging || !this.booted; }
  /** The animal you are has done something worth learning from. */
  earn(n: number, f: FormId = this.g.form) {
    if (this.mute || !TRAINED.includes(f)) return; const up = this.levels.earn(f, n), mine = this.store.earn(n), l = this.levels.of(f).level;
    if (up && (l % 5 === 0 || l <= 3 || up > 2)) { this.say(`${this.g.nameOf(f)} level ${l}`, l >= TOP_LEVEL ? 'As strong as they come' : `Stronger with every swim. Power ${powerOf(f, l).toFixed(1)}`, 1); } if (up) { this.g.me.glow = Math.max(this.g.me.glow, 0.6); this.chip.classList.remove('up'); void this.chip.offsetWidth; this.chip.classList.add('up'); }
    if (mine) { const s = this.store.s.level, got = [...SKINS, ...TRAILS].filter((u) => u.gate?.by === 'player' && u.gate.n > s - mine && u.gate.n <= s).map((u) => u.name); if (got.length || s % 5 === 0) this.say(`Player level ${s}`, got.length ? `${got.join(' and ')} unlocked` : 'The sea is getting to know you', 1); } if (up || mine) this.store.save();
  }
  note(m: Metric, n = 1, key?: string) { if (this.mute) return; if (this.store.note(m, n, key)) this.tick = Math.min(this.tick, 0.2); }
  /** A strike that did not land. */ survived() { if (this.mute) return; this.note('survive'); this.earn(ESCAPE); }

  // ------------------------------------------------------------ what levels are worth
  level(f: FormId = this.g.form) { return this.levels.of(f).level; }
  /** The level of somebody wild, as things stand. */ wild(id: number) { return wildLevel(this.level(), PACE[settings.difficulty], id); }
  /** Times what a blow lands for: yours, and theirs on you. */ get might() { return might(this.g.form, this.level()); }
  harm(kind: string, id: number) { return harm(kind, this.wild(id), this.g.form, this.level()) * (this.g.form === 'custom' ? CUSTOM.harm : 1); }
  /** Times how long a dodge stays good. */ get reflex() { return 1 + 0.5 * training(this.level()) + signature(this.g.form, this.level(), 'escape'); }
  /** Times the breath a boost costs. */ get effort() { return (1 - 0.25 * training(this.level())) * (1 - signature(this.g.form, this.level(), 'stamina')) * (this.g.form === 'custom' ? CUSTOM.effort : 1); }
  /** Hook the wildlife's own fights to all this. Called again when another era has been built. */
  arm() { const might = (a: { player: boolean }) => (a.player ? this.might : 1), tough = (by: Creature | Beast) => this.harm('species' in by ? by.species : by.form, by.id); this.g.reef.eco.edge = { might, tough }; for (const e of this.g.eras.all) e.eco.edge = { might, tough }; }

  // ------------------------------------------------------------ counting
  private get found() { const L = this.g.quest.wild.log; return COLLECTIBLES.filter((c) => L.has(c.id)).length; }
  value(m: Metric): number {
    const n = this.store.s.totals[m] ?? 0; switch (m) { case 'creature': return this.levels.best; case 'player': return this.store.s.level; case 'den': return this.den.items.length; case 'landmark': return Math.max(n, this.g.quest.wild.log.reached); case 'find': return this.found; default: return n; }
  }
  get quests(): QuestView[] {
    const s = this.store.s, daily = dailyQuests(s.day).map((quest) => { const at = s.today[quest.metric] ?? 0, done = s.dailies.includes(quest.id); return { quest, at: Math.min(at, quest.goal), ready: !done && at >= quest.goal, done, daily: true }; });
    return [...daily, ...LADDERS.map((l) => { const quest = l.find((q) => !s.claimed.includes(q.id)) ?? l[l.length - 1], done = s.claimed.includes(quest.id), at = this.value(quest.metric); return { quest, at: Math.min(at, quest.goal), ready: !done && at >= quest.goal, done, daily: false }; })];
  }
  /** Something is there to be collected. */ get waiting() { return this.quests.some((q) => q.ready); }
  get finished() { return this.store.s.claimed.length + (this.store.s.totals.daily ?? 0); }
  /** Take what a finished quest is worth. */
  claim(id: string) {
    const v = this.quests.find((q) => q.quest.id === id); if (!v?.ready) return false; const s = this.store.s; if (v.daily) { s.dailies.push(id); this.store.note('daily', 1); } else s.claimed.push(id); this.told.delete(id); this.pay(v.quest.xp); this.store.save(); this.check(); return true;
  }
  /** The animal you are learns too, unless you are not an animal just now. */ private pay(xp: number) { const f = TRAINED.includes(this.g.form) ? this.g.form : this.g.body.form; this.earn(xp, f); }
  meets(g: Gate) { return !g || (g.by === 'player' ? this.store.s.level : g.by === 'creature' ? this.levels.best : g.by === 'badges' ? this.store.s.badges.length : this.finished) >= g.n; }
  owned(d: DenItem) { return d.kind === 'treasure' ? this.g.quest.wild.log.has(d.from!) : d.kind === 'trophy' ? this.store.s.badges.includes(d.from!) : this.meets(d.gate); }
  /** @returns false if it is still locked, or already all out. */
  decorate(id: string, x: number, y: number) { const d = denItem(id); return !!d && this.owned(d) && this.den.place(id, x, y); }
  wear(kind: 'skin' | 'trail', id: string) { const u: Unlock | undefined = (kind === 'skin' ? SKINS : TRAILS).find((k) => k.id === id); if (!u || !this.meets(u.gate)) return false; this.store.s[kind] = id; this.store.save(); this.g.dirty = 3; return true; }
  /** Which skin the shader should draw, 0 for the animal's own. */ get skin() { return Math.max(0, SKINS.findIndex((k) => k.id === this.store.s.skin)); }
  /** The wake chosen here, or whatever the Trophy Reef has. */ get trail() { const t = this.store.s.trail; return t === 'reef' ? this.g.quest.trophies.worn.trail : t; }

  // ------------------------------------------------------------ time
  /** What was done before there were quests counts, but nobody is told about all of it at once. */
  private boot() { const s = this.store.s; for (const f of this.g.journal.forms) if (TRAINED.includes(f)) this.store.note('be', 1, f); this.booted = true; this.day(); for (const b of BADGES) if (!s.badges.includes(b.id) && this.value(b.metric) >= b.goal) s.badges.push(b.id); for (const q of this.quests) if (q.ready) this.told.add(q.quest.id); this.store.save(); this.arm(); }
  /** Has it become tomorrow? Anything finished and not collected is collected. */
  private day() { const now = this.today ?? dayOf(new Date()), s = this.store.s; if (s.day === now) return; if (s.day) for (const q of this.quests) if (q.daily && q.ready) this.claim(q.quest.id); this.store.turn(now); for (const d of dailyQuests(now)) this.told.delete(d.id); }
  /** For review: be another day. */ setDay(d: string | null) { this.today = d; this.day(); return this.store.s.day; }
  private check() {
    if (!this.booted) return; const s = this.store.s; for (const b of BADGES) if (!s.badges.includes(b.id) && this.value(b.metric) >= b.goal) { s.badges.push(b.id); this.store.save(); if (!this.g.staging) this.say(`Badge: ${b.name}`, 'You earned this. It is waiting in your den', 2); }
    for (const q of this.quests) if (q.ready && !this.told.has(q.quest.id)) { this.told.add(q.quest.id); this.store.save(); if (!this.g.staging) this.say(`Quest done: ${q.quest.name}`, this.g.input.touchMode ? 'Lovely work. Tap your level to collect' : 'Lovely work. Collect it on the Quest Board', 0); }
  }
  private say(title: string, line: string, tune: number) { if (this.words.length < 6) this.words.push({ title, line, tune }); }
  /** Every step of the sea: how far, and as whom. */
  step(dt: number) {
    const g = this.g, m = g.me; if (this.mute || g.busy) { this.me = null; return; } if (!TRAINED.includes(g.form)) return; if (this.me !== m) { this.me = m; this.was.copy(m.pos); this.note('be', 1, g.form); }
    const d = m.pos.distanceTo(this.was); this.was.copy(m.pos); if (d < 60 * dt + 0.5) this.swum += d; if (this.swum >= 5) { this.note('swim', this.swum); this.earn(this.swum * 0.03); this.swum = 0; }
  }
  /** Every frame, by the clock on the wall. */
  frame(dt: number) {
    const g = this.g, s = this.store.s; if ((this.tick -= dt) <= 0) { this.tick = 1; this.day(); this.check(); this.store.flush(); }
    const f = g.form, on = TRAINED.includes(f), l = this.level(f), k = this.levels.share(f), ready = this.waiting, key = `${on} ${l} ${k.toFixed(2)} ${ready}`; if (key !== this.last) { this.last = key; const c = this.chip; c.classList.toggle('on', on); c.classList.toggle('ready', ready); c.querySelector('b')!.textContent = `Lv ${l}`; c.style.setProperty('--k', k.toFixed(2)); c.setAttribute('aria-label', `Level ${l}. ${ready ? 'A reward is waiting. ' : ''}Open the Quest Board`); }
    this.board.frame(`${s.day} ${this.store.version} ${this.levels.version} ${this.den.version} ${f}`);
    /* It waits its turn: never over another message, never in a menu, and never while time stands still. */ if (g.hud.speaking || g.busy || g.sheet || g.frozen || g.hold || g.lens.on || g.microbe.on || g.quest.hunt.active || g.survival.threat) { this.quiet = 0; return; } if ((this.quiet += dt) > 1.2) this.speak();
  }
  /** Say the next thing there is to say. */
  speak() { const w = this.words.shift(); if (!w) return null; this.quiet = 0; this.g.hud.toast(w.title, w.line); this.g.audio.fanfare(w.tune); magic.burst((['quest', 'level', 'badge'] as const)[w.tune] ?? 'quest', this.g.hud.said); this.g.feel(w.tune ? 'rank' : 'gift', 0.7); return w.title; }

  get state() { const g = this.g, s = this.store.s; return { player: { level: s.level, xp: s.xp, share: this.store.share }, creature: { form: g.form, ...this.levels.of(g.form), power: powerOf(g.form, this.level()), stats: statsAt(g.form, this.level()) }, day: s.day, quests: this.quests.map(({ quest: q, ...v }) => ({ id: q.id, metric: q.metric, name: q.name, goal: q.goal, xp: q.xp, ...v })), badges: [...s.badges], skin: s.skin, trail: s.trail, den: this.den.data, finished: this.finished, waiting: this.words.map((w) => w.title), open: this.board.open ? this.board.tab : null, growth: growth(this.level()) }; }
}
