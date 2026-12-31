import './survival.css';
import { FORMS } from '../core/forms';
import { navHint } from '../ui/xbox';
import { TUNING } from './Difficulty';
import { HEART } from './icons';
import type { Death } from './Survival';
import { clock } from './SurvivalHud';

export type SummaryPick = 'again' | 'explore' | 'load';
const far = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} km`);

/** The kindest true thing there is to say about it. */
const fond = ({ run: r }: Death) => (r.discoveries > 0 ? `You found ${r.discoveries === 1 ? 'something nobody had shown you' : `${r.discoveries} hidden things`}, and they stay found.` : r.nearMisses > 2 ? `You slipped away ${r.nearMisses} times. That took nerve.` : r.time > 300 ? 'That was a long, brave swim.' : 'Every swim teaches the next one.');

/** How it ended, and how far it got. It stays until one of its three ways on is taken. */
export class RunSummary {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onPick = (_: SummaryPick) => {}; onGesture = () => {};
  constructor(root: HTMLElement) {
    const e = this.el; e.id = 'run-summary'; e.className = 'sheet run'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-labelledby', 'run-title');
    e.innerHTML = `<div class="sheet-card"><header>${HEART}<h2 id="run-title">Until the next tide</h2><span class="run-how"></span></header><p class="run-cause"></p><dl class="run-stats"></dl><p class="run-seas"></p><div class="run-go"><button data-pick="again" data-nav-first>Swim again</button><button data-pick="explore">Rest in Explore Mode</button><button data-pick="load">Load Save</button></div></div>`;
    e.querySelector('.sheet-card')!.append(navHint()); for (const b of e.querySelectorAll<HTMLElement>('[data-pick]')) b.addEventListener('click', () => { this.onGesture(); this.onPick(b.dataset.pick as SummaryPick); }); root.append(e);
  }
  show(d: Death) {
    const q = (s: string) => this.el.querySelector<HTMLElement>(s)!, r = d.run, rows: [string, string][] = [['Time survived', clock(r.time)], ['Distance travelled', far(r.distance)], ['Seas visited', String(r.seas.length)], ['Discoveries made', String(r.discoveries)], ['Near misses survived', String(r.nearMisses)], ['Meals eaten', String(r.meals)]];
    q('.run-how').textContent = `${FORMS[d.form].name}, ${TUNING[d.difficulty].name}`; q('.run-cause').textContent = d.cause; q('.run-stats').innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''); q('.run-seas').textContent = `${fond(d)}${r.seas.length ? ` You knew ${r.seas.join(', ')}.` : ''}`; this.toggle(true);
  }
  toggle(on: boolean) { if (on === this.open) return; this.open = on; if (on) this.el.querySelector('.sheet-card')!.scrollTop = 0; this.el.classList.toggle('on', on); this.onToggle(on); }
}
