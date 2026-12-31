import './board.css';
import { FORMS, type FormId } from '../core/forms';
import { portrait, svg } from '../ui/glyphs';
import { TROPHY } from '../ui/icons';
import { navHint } from '../ui/xbox';
import { DEN, DEN_ITEMS, denItem, THEMES, type Theme } from './den';
import { denArt } from './denArt';
import { TRAINED, type Progression, type QuestView } from './Progression';
import { playerCost } from './ProgressStore';
import { BADGES, gateText, SKINS, TRAILS, type Unlock } from './quests';
import { levelCost, powerOf, speciesOf, STATS, statsAt, TOP_LEVEL } from './stats';
import { magic } from '../ui/Magic';

export const FLAG = svg('<path d="M6 21V4M6 5c4-2.500 7 2.500 12 0v9c-5 2.500-8-2.500-12 0"/>'); export const MEDAL = svg('<circle cx="12" cy="9" r="5.500"/><path d="m8.500 13.500-2 7.500L12 18.500 17.500 21l-2-7.500"/>'); export const HOME = svg('<path d="M4 20c0-9 3-15 8-15s8 6 8 15zM9.500 20c0-4 1-6 2.500-6s2.500 2 2.500 6"/>'); const TICK = svg('<path d="m5 12.500 4.500 4.500L19 7.500"/>'), LOCK = svg('<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>'), BAG = svg('<path d="M5 9h14l1 11H4zM8.500 9V7.500a3.500 3.500 0 0 1 7 0V9"/>'), CHART = svg('<path d="M5 20v-6M12 20V9M19 20V4"/>');
export type BoardTab = 'quests' | 'creature' | 'badges' | 'collection' | 'den';
const TABS: [BoardTab, string, string][] = [['quests', FLAG, 'Quests'], ['creature', CHART, 'Levels'], ['badges', MEDAL, 'Badges'], ['collection', BAG, 'Collect'], ['den', HOME, 'Den']];
const pct = (k: number) => `${Math.round(Math.min(1, Math.max(0, k)) * 100)}%`, num = (n: number) => Math.floor(n).toLocaleString('en');
const bar = (at: number, of: number, label: string) => `<u class="pb" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${of}" aria-valuenow="${Math.floor(at)}"><s style="width:${pct(at / of)}"></s></u>`;

/** The Quest Board: what there is to do, how strong everybody is, what has been earned, and the den to keep it in. */
export class Board {
  readonly el = document.createElement('section'); open = false; tab: BoardTab = 'quests'; onToggle = (_: boolean) => {}; onGesture = () => {}; /** Something nice was done here; the number is a note. */ onJoy = (_: number) => {}; private key = ''; private look: FormId | null = null; /** What is being carried in the den, and the spot it came from. */ private hand: { id: string; from: [number, number] | null } | null = null; private note = ''; private drag: { x: number; y: number; at: [number, number]; ghost: HTMLElement | null } | null = null; private dragged = false;
  constructor(root: HTMLElement, private readonly p: Progression) {
    const e = this.el; e.id = 'quest-board'; e.className = 'sheet board'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', 'Quest Board');
    e.innerHTML = `<div class="sheet-card"><header>${FLAG}<h2>Quest Board</h2><div class="pb-me"></div><button class="close" aria-label="Close the Quest Board">×</button></header><div class="pb-tabs" role="tablist" aria-label="Quest Board">${TABS.map(([id, icon, t]) => `<button role="tab" data-tab="${id}" data-key="tab:${id}" id="pb-tab-${id}" aria-controls="pb-body">${icon}<span>${t}</span></button>`).join('')}</div><div id="pb-body" class="pb-body" role="tabpanel"></div></div>`; e.querySelector('.sheet-card')!.append(navHint());
    e.addEventListener('pointerdown', (v) => { if (v.target === e) { this.onGesture(); this.toggle(false); } else this.grab(v); }); e.addEventListener('pointermove', (v) => this.pull(v)); for (const k of ['pointerup', 'pointercancel'] as const) e.addEventListener(k, (v) => this.drop(v));
    e.addEventListener('click', (v) => { const b = (v.target as HTMLElement).closest<HTMLElement>('button'); if (this.dragged && v.detail) { /* the end of a drag, and not a press */ this.dragged = false; return; } if (b) { this.onGesture(); this.press(b); } }); root.append(e);
  }
  show(tab: BoardTab) { this.tab = tab; this.look = null; this.hand = null; this.note = ''; this.key = ''; if (this.open) { this.draw(); return; } this.toggle(true); }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; this.hand = null; if (on) { this.draw(); this.el.querySelector('.sheet-card')!.scrollTop = 0; } else { this.drag?.ghost?.remove(); this.drag = null; this.dragged = false; } this.el.classList.toggle('on', on); this.onToggle(on); }
  /** Draw again if anything it shows has changed. */ frame(key: string) { if (this.open && key !== this.key && !this.drag) { const first = !this.key; this.key = key; if (!first) this.draw(); } }

  private press(b: HTMLElement) {
    const d = b.dataset, P = this.p; if (b.classList.contains('close')) { this.toggle(false); return; } if (d.tab) { this.tab = d.tab as BoardTab; this.hand = null; this.note = ''; this.el.querySelector('.sheet-card')!.scrollTop = 0; } else if (d.claim) { const at = b.getBoundingClientRect(); if (P.claim(d.claim)) { magic.burst('quest', at); this.onJoy(6); } } else if (d.intro !== undefined) { P.store.s.intro = true; P.store.save(); } else if (d.form) this.look = d.form as FormId; else if (d.skin) P.wear('skin', d.skin); else if (d.trail) P.wear('trail', d.trail);
    else if (d.theme) P.den.theme = d.theme as Theme; else if (d.item) { this.hand = this.hand?.id === d.item && !this.hand.from ? null : { id: d.item, from: null }; this.note = this.hand ? `${denItem(d.item)!.name}: now pick a spot` : ''; } else if (d.cell) this.cell(d.cell.split(',').map(Number) as [number, number]); else if (d.away !== undefined) { const h = this.hand; if (h?.from) P.den.take(...h.from); this.hand = null; this.note = h ? `${denItem(h.id)!.name} is back in the box` : ''; } else if (d.clear !== undefined) { P.den.clear(); this.hand = null; this.note = 'All packed away'; }
    this.draw(); if (this.fresh) { const c = this.el.querySelector(`[data-cell="${this.fresh}"]`); this.fresh = ''; c?.classList.add('settled'); magic.burst('den', c); this.onJoy(3); }
  }
  /** The spot something has just been put in. */ private fresh = '';
  private cell(at: [number, number]) {
    const P = this.p, h = this.hand, was = P.den.at(...at); if (!h) { if (was) { this.hand = { id: was.id, from: at }; this.note = `${denItem(was.id)!.name}: pick a new spot, or put it away`; } else this.note = 'Pick something from the box first'; return; }
    if (h.from) { P.den.move(h.from, at); this.hand = null; this.note = 'Moved'; } else if (P.decorate(h.id, ...at)) { const d = denItem(h.id)!; this.note = `${d.name} placed. It looks at home`; this.fresh = at.join(); if (P.den.out(h.id) >= d.most) this.hand = null; } else { this.note = 'That one is already out'; this.hand = null; }
  }

  // ------------------------------------------------------------ dragging, for those who would rather
  private spot(v: PointerEvent) { const c = document.elementFromPoint(v.clientX, v.clientY)?.closest<HTMLElement>('[data-cell]'); return c && this.el.contains(c) ? (c.dataset.cell!.split(',').map(Number) as [number, number]) : null; }
  private grab(v: PointerEvent) { this.dragged = false; const c = (v.target as HTMLElement).closest<HTMLElement>('[data-cell].full'); if (c && !this.hand) this.drag = { x: v.clientX, y: v.clientY, at: c.dataset.cell!.split(',').map(Number) as [number, number], ghost: null }; }
  private pull(v: PointerEvent) {
    const D = this.drag; if (!D) return; if (!D.ghost) { if (Math.hypot(v.clientX - D.x, v.clientY - D.y) < 8) return; const it = this.p.den.at(...D.at); if (!it) { this.drag = null; return; } D.ghost = document.createElement('div'); D.ghost.className = 'den-ghost'; D.ghost.innerHTML = denArt(denItem(it.id)!); this.el.append(D.ghost); this.el.querySelector(`[data-cell="${D.at}"]`)?.classList.add('lifted'); } D.ghost.style.left = `${v.clientX}px`; D.ghost.style.top = `${v.clientY}px`;
  }
  private drop(v: PointerEvent) { const D = this.drag; this.drag = null; if (!D?.ghost) return; D.ghost.remove(); this.dragged = true; setTimeout(() => (this.dragged = false), 60); const to = v.type === 'pointerup' ? this.spot(v) : null; if (to) { this.p.den.move(D.at, to); this.note = 'Moved'; } this.draw(); }

  // ------------------------------------------------------------ drawing
  private draw() {
    this.key = ''; /* drawn just now: the next frame only takes note, so nothing is swapped from under a finger */ const e = this.el, P = this.p, s = P.store.s, a = document.activeElement as HTMLElement | null, was = a && e.contains(a) ? a.dataset.key : undefined; e.querySelector('.pb-me')!.innerHTML = `<b>Player level ${s.level}</b>${bar(s.level >= TOP_LEVEL ? 1 : s.xp, s.level >= TOP_LEVEL ? 1 : playerCost(s.level), 'Player experience')}`;
    const ready = P.quests.filter((q) => q.ready).length; for (const b of e.querySelectorAll<HTMLElement>('[data-tab]')) { const on = b.dataset.tab === this.tab; b.setAttribute('aria-selected', String(on)); b.toggleAttribute('data-nav-first', on); b.classList.toggle('ready', b.dataset.tab === 'quests' && ready > 0); } const body = e.querySelector<HTMLElement>('#pb-body')!; body.setAttribute('aria-labelledby', `pb-tab-${this.tab}`); body.dataset.on = this.tab; body.innerHTML = this[this.tab]();
    if (was && this.open) (e.querySelector<HTMLElement>(`[data-key="${was}"]:not(:disabled)`) ?? e.querySelector<HTMLElement>(`[data-tab="${this.tab}"]`))?.focus({ preventScroll: true });
  }
  private quest({ quest: q, at, ready, done }: QuestView) { return `<li class="pb-q${ready ? ' ready' : ''}${done ? ' done' : ''}" data-quest="${q.id}"><div><b>${q.name}</b><p>${q.how}</p>${bar(at, q.goal, q.name)}</div>${ready ? `<button data-claim="${q.id}" data-key="claim:${q.id}">Collect<small>+${q.xp} XP</small></button>` : `<em>${done ? `${TICK}Done` : `${num(at)} / ${num(q.goal)}<small>+${q.xp} XP</small>`}</em>`}</li>`; }
  private quests() {
    const Q = this.p.quests, first = (a: QuestView, b: QuestView) => Number(b.ready) - Number(a.ready) || Number(a.done) - Number(b.done), intro = this.p.store.s.intro ? '' : `<div class="pb-intro"><ol><li>${FLAG}<b>Do quests</b><span>Swim, explore, escape</span></li><li>${CHART}<b>Level up</b><span>You and your animal get stronger</span></li><li>${HOME}<b>Build a den</b><span>Show off what you find</span></li></ol><button data-intro data-key="intro">Got it</button></div>`;
    return `${intro}<h3>Today’s quests</h3><ul class="pb-list day">${Q.filter((q) => q.daily).sort(first).map((q) => this.quest(q)).join('')}</ul><h3>Adventures</h3><ul class="pb-list">${Q.filter((q) => !q.daily).sort(first).map((q) => this.quest(q)).join('')}</ul>`;
  }
  private creature() {
    const L = this.p.levels, now = this.p.state.creature.form, f = this.look ?? (TRAINED.includes(now) ? now : 'dolphin'), l = L.of(f), sp = speciesOf(f), st = statsAt(f, l.level), max = 14 * 4; const top = l.level >= TOP_LEVEL;
    return `<div class="pb-hero" data-hero="${f}">${portrait(f)}<div><h3>${FORMS[f].name}${f === now ? ' <i>You</i>' : ''}</h3><p class="pb-lv"><b>Level ${l.level}</b><span>${top ? 'Top level' : `${num(l.xp)} / ${levelCost(l.level)} XP`}</span></p>${bar(top ? 1 : l.xp, top ? 1 : levelCost(l.level), 'Animal experience')}<p class="pb-sig"><b>${sp.signature.name}</b> ${sp.signature.does}</p></div><p class="pb-pow"><b data-power>${powerOf(f, l.level).toFixed(1)}</b><span>Power</span><small>${sp.power} at the start, +3% a level</small></p></div>
      <dl class="pb-stats">${STATS.map(([k, t]) => `<div data-stat="${k}"><dt>${t}</dt><dd>${bar(st[k], max, t)}<b>${st[k].toFixed(1)}</b></dd></div>`).join('')}</dl><p class="pb-tip">More power means predators miss you more, and hurt you less. A small animal at a high level can match a big one: a tuna at level 100 is as strong as a shark at level 20.</p>
      <h3>Every animal</h3><div class="pb-grid">${TRAINED.map((k) => `<button data-form="${k}" data-key="form:${k}" aria-pressed="${k === f}">${portrait(k)}<span><b>${FORMS[k].name}</b><small>Lv ${L.of(k).level} · Power ${powerOf(k, L.of(k).level).toFixed(1)}</small></span></button>`).join('')}</div>`;
  }
  private badges() { const P = this.p, got = P.store.s.badges; return `<h3>${got.length} of ${BADGES.length} badges</h3>${bar(got.length, BADGES.length, 'Badges')}<ul class="pb-badges">${BADGES.map((b) => { const on = got.includes(b.id), at = Math.min(b.goal, P.value(b.metric)); return `<li data-badge="${b.id}" class="${on ? 'on' : ''}" style="--c:${b.color}"><i>${on ? MEDAL : LOCK}</i><div><b>${b.name}</b><p>${b.how}</p>${on ? '' : bar(at, b.goal, b.name)}</div></li>`; }).join('')}</ul>`; }
  private collection() {
    const P = this.p, lived = new Set(P.store.s.seen.be ?? []), all = DEN_ITEMS, have = all.filter((d) => P.owned(d)).length, wear = (kind: 'skin' | 'trail', l: readonly Unlock[]) => `<div class="pb-wear">${l.map((u) => { const ok = P.meets(u.gate); return `<button data-${kind}="${u.id}" data-key="${kind}:${u.id}" aria-pressed="${P.store.s[kind] === u.id}" class="${ok ? '' : 'locked'}"${ok ? '' : ' aria-disabled="true"'}><i style="background:${u.swatch}">${ok ? '' : LOCK}</i><b>${u.name}</b><small>${ok ? 'Unlocked' : gateText(u.gate)}</small></button>`; }).join('')}</div>`, n = (l: readonly Unlock[]) => `${l.filter((u) => P.meets(u.gate)).length} of ${l.length}`;
    return `<h3>Skins <span>${n(SKINS)}</span></h3>${wear('skin', SKINS)}<h3>Trails <span>${n(TRAILS)}</span></h3>${wear('trail', TRAILS)}<h3>Animals you have been <span>${TRAINED.filter((f) => lived.has(f)).length} of ${TRAINED.length}</span></h3>${bar(TRAINED.filter((f) => lived.has(f)).length, TRAINED.length, 'Animals')}<ul class="pb-met">${TRAINED.map((f) => `<li class="${lived.has(f) ? 'on' : ''}" data-met="${f}">${portrait(f)}<b>${lived.has(f) ? FORMS[f].name : '?'}</b></li>`).join('')}</ul><h3>Den things <span>${have} of ${all.length}</span></h3>${bar(have, all.length, 'Den things')}`;
  }
  private den() {
    const P = this.p, D = P.den, h = this.hand, mine = DEN_ITEMS.filter((d) => P.owned(d)), soon = DEN_ITEMS.filter((d) => d.kind === 'plant' && !P.owned(d)); let cells = '';
    for (let y = 0; y < DEN.rows; y++) for (let x = 0; x < DEN.cols; x++) { const p = D.at(x, y), d = p && denItem(p.id); cells += `<button data-cell="${x},${y}" data-key="cell:${x},${y}" class="${d ? 'full' : ''}${h?.from && h.from[0] === x && h.from[1] === y ? ' held' : ''}"${d ? ` data-has="${d.id}"` : ''} aria-label="Row ${y + 1}, spot ${x + 1}: ${d ? d.name : 'empty'}">${d ? denArt(d) : ''}</button>`; }
    return `<div class="den-room${h ? ' placing' : ''}" data-theme="${D.theme}"><div class="den-cells">${cells}</div></div><div class="den-bar"><p class="den-note" role="status">${this.note || (D.items.length ? 'Pick something, then pick a spot. Drag to move' : 'This place is yours. Pick something, then pick a spot')}</p>${h ? '<button data-away data-key="away">Put away</button>' : ''}${D.items.length && !h ? '<button data-clear data-key="clear">Clear all</button>' : ''}</div>
      <div class="den-themes" role="group" aria-label="Water colour">${THEMES.map(([t, n]) => `<button data-theme="${t}" data-key="theme:${t}" aria-pressed="${D.theme === t}">${n}</button>`).join('')}</div><h3>Your box</h3><div class="den-box">${mine.map((d) => { const left = d.most - D.out(d.id); return `<button data-item="${d.id}" data-key="item:${d.id}" aria-pressed="${h?.id === d.id && !h.from}"${left ? '' : ' disabled'}>${denArt(d)}<b>${d.name}</b>${d.most > 1 ? `<small>${left} left</small>` : left ? '' : '<small>In the den</small>'}</button>`; }).join('')}${soon.map((d) => `<div class="locked">${denArt(d)}<b>${d.name}</b><small>${gateText(d.gate)}</small></div>`).join('')}</div><p class="pb-tip">${TROPHY} Treasures you find and badges you earn turn up here by themselves.</p>`;
  }
}
