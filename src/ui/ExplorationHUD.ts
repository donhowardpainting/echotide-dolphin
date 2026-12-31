import { CATEGORIES, placeOf, type Discovery } from '../core/discoveries';
import { DEEPEST, ZONES, zoneAt, type ZoneId } from '../core/depthZones';
import { svg } from './glyphs';
import './world-map.css';
import { magic } from './Magic';

export const MAP_ICON = svg('<path d="M3.500 6.500 9 4l6 2.500L20.500 4v13.500L15 20l-6-2.500L3.500 20zM9 4v13.500M15 6.500V20"/>');
export const SONAR_ICON = svg('<circle cx="12" cy="12" r="2"/><path d="M7.500 16.500a6.400 6.400 0 0 1 0-9M16.500 7.500a6.400 6.400 0 0 1 0 9M4.700 19.300a10.300 10.300 0 0 1 0-14.600M19.300 4.700a10.300 10.300 0 0 1 0 14.600"/>');
/** The meter is stretched near the top, where most of the swimming is. */
const along = (d: number) => Math.pow(Math.min(1, d / DEEPEST), 0.62) * 100;
const SHOWN = 5, /** With another waiting, a discovery makes way after this long. */ BRIEF = 1.6;

/** Which sea this is, how deep you are, what the sonar heard and what you have just found. All of it stays out of everything else's way. */
export class ExplorationHUD {
  readonly el = document.createElement('div'); onMap = () => {}; onSonar = () => {}; private readonly q: <T extends HTMLElement = HTMLElement>(s: string) => T; private zone: ZoneId | null = null; private was = ''; private sonarT = 0; private bannerT = 0; private toastT = 0; private last = 0; private readonly due: { d: Discovery; n: number; of: number }[] = [];
  constructor(private readonly root: HTMLElement) {
    const e = this.el; e.className = 'explore'; e.innerHTML = `<div class="xp-top"><button id="region-pill" class="xp-pill" aria-label="Open the World Map">${MAP_ICON}<b></b><em></em></button><button id="sonar-btn" class="xp-ping" aria-label="Sonar ping" title="Sonar ping (P)">${SONAR_ICON}</button></div>
<p id="sonar-readout" class="xp-sonar" role="status"></p><p id="heading-hint" class="xp-sonar xp-way" role="status"><i aria-hidden="true"></i><span></span> <b></b> <em aria-hidden="true"></em></p><p id="region-banner" class="xp-banner" role="status"><small>Entering</small><b></b></p>
<div id="depth-meter" class="xp-depth" aria-label="Depth"><p><b class="xp-m">0m</b><span class="xp-zone"></span></p><i class="xp-bar" style="background:linear-gradient(${ZONES.map((z) => `${z.color} ${along(z.from)}%, ${z.color} ${along(z.to) - 3}%`).join(',')})">${ZONES.slice(1).map((z) => `<s style="top:${along(z.from)}%"></s>`).join('')}<u></u></i></div>
<div id="discovery-toast" class="xp-toast" role="status" aria-live="polite"><i></i><div><small></small><b></b><p></p></div><em></em></div>`;
    root.append(e); this.q = <T extends HTMLElement>(s: string) => e.querySelector<T>(s)!; this.q('#region-pill').addEventListener('click', () => this.onMap()); this.q('#sonar-btn').addEventListener('click', () => this.onSonar());
  }
  /** Say something in the sonar's line for a few seconds; the text may be renewed while it shows. */
  sonar(text: string, sec = 7) { this.sonarT = Math.max(this.sonarT, sec); this.q('#sonar-readout').textContent = text; }
  /** Say where the current ahead leads, for as long as it does. It takes the sonar's line, and comes before it. */
  heading(h: { lead: string; name: string; tail: string; color: string; /** Another sea is close: a card about something found waits, or is cut short, rather than hide it. */ urgent: boolean } | null) {
    this.bound = !!h; this.urgent = !!h?.urgent; if (!h) return; const key = `${h.lead}|${h.name}|${h.tail}`; if (key === this.said) return; this.said = key; const e = this.q('#heading-hint'), set = (s: string, t: string) => { const n = e.querySelector(s)!; if (n.textContent !== t) n.textContent = t; }; set('span', h.lead); set('b', h.name); set('em', h.tail); e.style.setProperty('--c', h.color);
  }
  private bound = false; private urgent = false; private said = '';
  get hearing() { return this.sonarT > 0; }
  hush() { this.sonarT = 0; }
  banner(name: string, color: string) { const b = this.q('#region-banner'); b.querySelector('b')!.textContent = name; b.style.setProperty('--c', color); this.bannerT = 3.2; }
  found(d: Discovery, n: number, of: number) { this.due.push({ d, n, of }); }
  /** Forget anything not yet said. */ clear() { this.due.length = 0; this.toastT = this.sonarT = this.bannerT = 0; this.bound = this.urgent = false; this.show(); }
  private show() { this.q('#discovery-toast').classList.toggle('on', this.toastT > 0); this.root.classList.toggle('finding', this.toastT > 0); const w = this.bound && this.toastT <= 0; this.q('#heading-hint').classList.toggle('on', w); this.root.classList.toggle('bound', w); this.q('#sonar-readout').classList.toggle('on', this.sonarT > 0 && this.toastT <= 0 && !w); const b = this.bannerT > 0 && this.toastT <= 0 && !w; this.q('#region-banner').classList.toggle('on', b); this.root.classList.toggle('entering', b); }
  /** Notices keep the clock's time, not the sea's: a slow picture must not leave one in the way. */ frame(o: { on: boolean; name: string; short: string; color: string; found: number; total: number; depth: number; paused: boolean }) {
    const now = performance.now(), dt = Math.min(1, (now - this.last) / 1000); this.last = now; this.el.classList.toggle('on', o.on); if (!o.on) { this.root.classList.remove('finding', 'entering', 'bound'); return; } if (!o.paused) { this.sonarT -= dt; this.bannerT -= dt; this.toastT -= dt; }
    if (this.urgent && this.toastT <= SHOWN - BRIEF) this.toastT = 0; if (this.due.length && !this.urgent && this.toastT <= SHOWN - BRIEF) { const { d, n, of } = this.due.shift()!, c = CATEGORIES[d.category], t = this.q('#discovery-toast'); t.style.setProperty('--c', c.color); t.querySelector('i')!.innerHTML = svg(c.icon); t.querySelector('small')!.textContent = `${c.one} discovered · ${placeOf(d).short}${n === 1 ? ' · your very first' : ''}`; t.querySelector('b')!.textContent = d.name; t.querySelector('p')!.textContent = d.fact; t.querySelector('em')!.textContent = `${n}/${of}`; this.toastT = SHOWN; magic.burst('wonder', t); } this.show();
    const z = zoneAt(o.depth), m = `${Math.round(o.depth)}m`, key = `${o.name}|${o.found}|${m}`; if (key === this.was) return; this.was = key; const p = this.q('#region-pill'), b = p.querySelector('b')!; b.textContent = this.root.classList.contains('compact') ? o.short : o.name; p.querySelector('em')!.textContent = `${o.found}/${o.total}`; p.style.setProperty('--c', o.color); this.q('.xp-m').textContent = m; this.q<HTMLElement>('.xp-bar u').style.top = `${along(o.depth)}%`;
    if (z.id !== this.zone) { this.zone = z.id; const D = this.q('#depth-meter'); D.dataset.zone = z.id; D.style.setProperty('--c', z.color); this.q('.xp-zone').textContent = z.name; }
  }
}
