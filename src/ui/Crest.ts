import './v10.css';
import { BIOMES, type BiomeId } from '../core/biomes';
import type { BossModel } from '../game/Leviathan';
import { COMPASS } from './icons';
import { swap } from './xbox';
import { LENS } from '../micro/MicroHUD';


/** The row under your name (where you are, the log, what is new) and the Leviathan's health bar. */
export class Crest {
  readonly el = document.createElement('div'); readonly boss = document.createElement('section'); onBiome = () => {}; onLog = () => {}; onLens = () => {}; onNews = () => {}; onAim = () => {}; onGesture = () => {}; private last: Record<string, string> = {}; private readonly $: Record<string, HTMLElement> = {}; private readonly pips: HTMLElement[];
  constructor(private readonly root: HTMLElement) {
    const e = this.el; e.className = 'crest'; e.innerHTML = `<button class="bio" id="biome-badge" data-c="bio" title="Travel to another biome (C)"><i></i><span data-c="name"></span></button><button class="cr" data-c="log" aria-label="Explorer’s Log" title="Explorer’s Log (G)">${COMPASS}<u data-c="found"></u></button><button class="cr mz-open" id="micro-btn" data-c="lens" aria-label="Micro-Lens" title="Micro-Lens (8)">${LENS}</button><button class="ver" data-c="ver" aria-label="What's new in version 13" title="What's new">v13</button>`;
    const b = this.boss; b.className = 'boss'; b.id = 'boss-bar'; b.setAttribute('role', 'status'); b.setAttribute('aria-label', 'Leviathan'); b.innerHTML = `<header><b data-c="who"></b><em data-c="lvl"></em><span data-c="does"></span></header><div class="boss-hp" role="progressbar" aria-label="Health" aria-valuemin="0" aria-valuemax="100"><s></s><u></u></div><footer><span class="pips" aria-hidden="true"><i></i><i></i><i></i></span><span data-c="hint"></span><button data-c="aim" aria-pressed="false">Aim<kbd data-xk="R3">U</kbd></button></footer>`;
    root.append(e, b); for (const n of [...e.querySelectorAll<HTMLElement>('[data-c]'), ...b.querySelectorAll<HTMLElement>('[data-c]')]) this.$[n.dataset.c!] = n; this.pips = [...b.querySelectorAll<HTMLElement>('.pips i')];
    const press = (k: string, f: () => void) => this.$[k].addEventListener('click', () => { this.$[k].blur(); this.onGesture(); f(); }); press('bio', () => this.onBiome()); press('log', () => this.onLog()); press('lens', () => this.onLens()); press('ver', () => this.onNews()); press('aim', () => this.onAim());
  }
  private set(k: string, v: string) { if (this.last[k] === v) return; this.last[k] = v; this.$[k].textContent = v; }
  /** @param here null away from the modern sea. `living` is false among atoms and stars, where none of this has a place. */
  frame(o: { living: boolean; here: BiomeId | null; found: boolean; boss: BossModel | null }) {
    const c = this.root.classList; c.toggle('crested', o.living); c.toggle('nobiome', !o.here); c.toggle('bossing', !!o.boss && o.living); this.$.found.classList.toggle('on', o.found); if (o.here && this.last.here !== o.here) { this.last.here = o.here; const b = BIOMES[o.here]; this.set('name', b.short); this.$.bio.style.setProperty('--bc', b.color); this.$.bio.dataset.biome = o.here; this.$.bio.setAttribute('aria-label', `${b.name}. Travel to another biome`); }
    const B = o.boss; if (!B) return; this.set('who', B.name); this.set('lvl', B.level === 2 ? 'Enraged' : ''); this.set('does', B.status); this.set('hint', B.hint); const b = this.boss, k = B.k.toFixed(3); if (this.last.k !== k) { this.last.k = k; b.style.setProperty('--k', k); b.querySelector('.boss-hp')!.setAttribute('aria-valuenow', String(Math.round(B.k * 100))); } b.style.setProperty('--w', B.wind.toFixed(2)); b.dataset.phase = B.phase; b.classList.toggle('open', B.open); this.pips.forEach((p, i) => { p.className = `${B.nodes[i] ? 'up' : ''}${B.lock === i ? ' at' : ''}`; }); this.$.aim.setAttribute('aria-pressed', String(B.lock >= 0));
  }
  device(pad: boolean) { for (const k of this.root.querySelectorAll<HTMLElement>('kbd[data-xk]')) swap(k, pad ? (k.dataset.xk as 'Y') : null); }
}
