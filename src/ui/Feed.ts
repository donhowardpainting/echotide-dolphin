import './feed.css';
import { clamp } from '../core/math';
import type { Chronicle, Entry } from '../game/Chronicle';
import type { WildEvent } from '../creatures/Ecosystem';
import { svg } from './glyphs';

export type Zoom = 'off' | 'whisper' | 'stream';
const ORDER: Zoom[] = ['whisper', 'stream', 'off'], KEY = 'echotide.feed', SHOWN = 70, /** Seconds a whispered thought stays up. */ LINGER = 8;
const TABS = { all: 'All', events: 'Events', voices: 'Voices' } as const; type Tab = keyof typeof TABS;
const I = { ear: svg('<path d="M4 6.500A2.500 2.500 0 0 1 6.500 4h11A2.500 2.500 0 0 1 20 6.500v7a2.500 2.500 0 0 1-2.500 2.500H11l-4.500 4v-4A2.500 2.500 0 0 1 4 13.500z"/><path d="M8 10h.010M12 10h.010M16 10h.010"/>'), more: svg('<path d="m7 14 5-5 5 5"/>'), less: svg('<path d="m7 10 5 5 5-5"/>') };
const NEXT: Record<Zoom, string> = { off: 'Show the wild feed', whisper: 'Open the full wild feed', stream: 'Hide the wild feed' };

/**
 * What the wild is doing, and what it might be thinking. Off is one small button; Whisper is the latest line or two, fading as
 * they age; Stream is the whole log with channels and a running count. One button, or V, steps through them.
 */
export class Feed {
  readonly el = document.createElement('section'); zoom: Zoom = 'whisper'; tab: Tab = 'all'; onGesture = () => {}; onZoom = (_: Zoom) => {};
  private readonly $: Record<string, HTMLElement> = {}; private readonly red = document.createElement('div'); private readonly vital: HTMLElement; private pain = 0; private last = ''; private shown = ''; private thought = 0; private seen = 0; private version = -1; private hint: HTMLElement | null = null;
  constructor(private root: HTMLElement, id: HTMLElement) {
    const e = this.el; e.id = 'consciousness-feed'; e.className = 'cf'; e.setAttribute('aria-label', 'Wild feed');
    e.innerHTML = `<div class="cf-panel" data-f="panel"><header><div class="cf-tabs" role="tablist">${(Object.keys(TABS) as Tab[]).map((t) => `<button role="tab" data-tab="${t}">${TABS[t]}</button>`).join('')}</div></header><dl class="cf-stats" data-f="stats">${[['hunts', 'Hunts'], ['eaten', 'Eaten'], ['forms', 'Forms'], ['notes', 'Notes']].map(([k, n]) => `<div><dt>${n}</dt><dd data-stat="${k}">0</dd></div>`).join('')}</dl><div class="cf-log" data-f="log" role="log" aria-live="off" tabindex="0"></div></div>
      <button class="cf-zoom" data-f="zoom">${I.ear}<i class="cf-chev">${I.more}</i><kbd data-pad="left">V</kbd></button><div class="cf-lines"><p class="cf-line" id="wildlife-event" data-f="event" role="status"></p><p class="cf-line" id="wild-voice" data-f="voice"></p></div><small class="cf-tally" data-f="tally"></small>`;
    this.red.className = 'hurt'; root.prepend(this.red); root.append(e); e.querySelectorAll<HTMLElement>('[data-f]').forEach((n) => (this.$[n.dataset.f!] = n)); this.vital = document.createElement('p'); this.vital.id = 'stamina'; this.vital.className = 'meter vital'; this.vital.setAttribute('role', 'meter'); this.vital.setAttribute('aria-label', 'Stamina'); this.vital.setAttribute('aria-valuemin', '0'); this.vital.setAttribute('aria-valuemax', '100'); this.vital.innerHTML = '<span>Stamina</span><i><u></u></i>'; id.append(this.vital);
    this.$.zoom.addEventListener('click', () => { this.onGesture(); this.$.zoom.blur(); this.cycle(); }); e.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.onGesture(); b.blur(); this.channel(b.dataset.tab as Tab); }));
    // The key hints come and go along the bottom; the feed rides on top of them.
    this.hint = root.querySelector('.hint'); if (this.hint) { const lift = () => e.style.setProperty('--lift', this.hint!.classList.contains('on') && this.hint!.offsetHeight ? `${this.hint!.offsetHeight + 10}px` : '0px'); new ResizeObserver(lift).observe(this.hint); new MutationObserver(lift).observe(this.hint, { attributes: true, attributeFilter: ['class'] }); }
    let z: Zoom = 'whisper'; try { const s = localStorage.getItem(KEY) as Zoom; if (ORDER.includes(s)) z = s; } catch { /* private mode */ } this.channel('all'); this.set(z, false);
  }
  cycle() { this.set(ORDER[(ORDER.indexOf(this.zoom) + 1) % ORDER.length]); }
  set(z: Zoom, keep = true) {
    this.zoom = z; this.el.dataset.zoom = z; this.root.classList.toggle('streaming', z === 'stream'); this.$.zoom.setAttribute('aria-label', NEXT[z]); this.$.zoom.title = NEXT[z]; this.$.zoom.querySelector('.cf-chev')!.innerHTML = z === 'stream' ? I.less : I.more; this.version = -1; if (keep) try { localStorage.setItem(KEY, z); } catch { /* private mode */ } if (z === 'stream') requestAnimationFrame(() => this.bottom()); this.onZoom(z);
  }
  channel(t: Tab) { this.tab = t; this.$.log.dataset.tab = t; this.el.querySelectorAll<HTMLElement>('[data-tab][role]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t))); this.bottom(); }
  private bottom() { this.$.log.scrollTop = 1e6; }
  private row(e: Entry) { const p = document.createElement('p'); this.fill(p, e); p.dataset.channel = e.channel; return p; }
  private fill(p: HTMLElement, e: Entry) { p.textContent = ''; p.dataset.kind = e.kind; const b = document.createElement('b'); b.textContent = `[${e.tag}]`; p.append(b, e.channel === 'voices' ? ` “${e.text}”` : ` ${e.text}`); if (e.by?.you) p.dataset.you = ''; else delete p.dataset.you; }
  private say(k: 'event' | 'voice', e: Entry | null) { const p = this.$[k]; p.classList.toggle('on', !!e); if (!e) return; this.fill(p, e); p.classList.remove('in'); void p.offsetWidth; p.classList.add('in'); }
  /** A new line, from the chronicle. */
  add(e: Entry) {
    const L = this.$.log, low = L.scrollTop + L.clientHeight > L.scrollHeight - 30; L.append(this.row(e)); while (L.childElementCount > SHOWN) L.firstElementChild!.remove(); if (low) this.bottom(); if (e.channel === 'voices') { this.say('voice', e); this.thought = LINGER; } this.seen++;
  }
  clear() { this.$.log.textContent = ''; this.say('voice', null); this.say('event', null); this.shown = ''; this.thought = 0; }

  /** A blow landed on the player, or a meal. */
  hurt(cost: number) { this.pain = Math.min(1, this.pain + 0.45 + cost); this.kick('hit'); }
  fed() { this.kick('fed'); }
  private kick(c: string) { this.vital.classList.remove('hit', 'fed'); void this.vital.offsetWidth; this.vital.classList.add(c); }
  frame(e: WildEvent | null, vigor: number | null, log: Chronicle, dt: number) {
    const key = e ? e.kind + e.text : ''; if (key !== this.shown) { this.shown = key; this.say('event', e && { id: 0, t: 0, channel: 'events', tag: e.tag, text: e.text, kind: e.kind }); } if (this.thought > 0 && (this.thought -= dt) <= 0) this.$.voice.classList.remove('on');
    if (log.version !== this.version) { this.version = log.version; const t = log.tally; for (const k of ['hunts', 'eaten', 'forms', 'notes'] as const) this.el.querySelector(`[data-stat="${k}"]`)!.textContent = String(t[k]); this.$.tally.textContent = `${t.hunts} ${t.hunts === 1 ? 'hunt' : 'hunts'} · ${t.eaten} eaten`; }
    const v = vigor ?? 1; this.vital.classList.toggle('on', v < 0.985); this.vital.classList.toggle('low', v < 0.4); this.vital.style.setProperty('--c', v.toFixed(3)); this.vital.setAttribute('aria-valuenow', String(Math.round(v * 100)));
    this.pain *= Math.exp(-2.1 * dt); const o = clamp(this.pain + (vigor === null ? 0 : (0.5 - v) * 0.5), 0, 1).toFixed(2); if (o !== this.last) { this.last = o; this.red.style.opacity = o; }
  }
}
