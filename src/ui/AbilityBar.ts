import './abilities.css';
import type { KitIcon } from '../core/abilities';
import type { FormId } from '../core/forms';
import { keyFor, settings } from '../core/Settings';
import { ABILITY_GLYPH, svg } from './glyphs';

export interface KitSlot { name: string; icon: KitIcon; does: string; /** Seconds to go. */ left: number; /** 0..1 of the way back. */ charge: number; /** Working right now. */ live: boolean }
export interface KitModel { form: FormId; rank: number; /** 0..1 of the way to the next rank. */ k: number; /** Abilities chained, or 0. */ chain: number; passive: { name: string; does: string; on: boolean }; slots: KitSlot[] }

/** The second and third abilities; the first has a picture of its own for every animal. */
export const KIT_ICON: Record<Exclude<KitIcon, 'signature'>, string> = {
  stun: '<path d="M13 2.500 5.500 13H11l-1 8.500L18.500 10H13z"/>',
  trap: '<ellipse cx="12" cy="6.500" rx="8" ry="3"/><path d="M4 6.500 7.500 19M20 6.500 16.500 19M12 9.500V20"/><circle cx="8.500" cy="13" r="1"/><circle cx="15.500" cy="15" r="1.200"/>',
  sense: '<path d="M2.500 12c5-7.500 14-7.500 19 0-5 7.500-14 7.500-19 0z"/><circle cx="12" cy="12" r="3"/>',
  wave: '<path d="M3 17c0-8 4-12 10-12 4 0 6 2.500 6 5s-2 4-4 4-3-1.500-2.500-3"/><path d="M3 20c3-2.500 6-2.500 9 0s6 2.500 9 0"/>',
  shield: '<path d="M12 3 4.500 6v5.500c0 4.500 3 8 7.500 9.500 4.500-1.500 7.500-5 7.500-9.500V6z"/><path d="M12 7.500v9"/>',
  quake: '<path d="M3 9h18M12 9l-2 4 3.500 2.500L11 21M5 13l-1.500 3M19 13l1.500 3M8 3l1 3M16 3l-1 3"/>',
  claw: '<path d="M6 3c1 6 1 11-2 17M12 3c1 6 1 12-2 18M18 3c1 6 1 11-2 17"/>',
  dive: '<path d="M12 3v14M6 12l6 6 6-6M4 21h16"/>',
  grab: '<path d="M4 4c7 0 9 4 7 8-1.500 3 0 5.500 3 5.500a3.500 3.500 0 1 0-3-5.500M20 5c-4 0-6 1.500-6.500 4"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7a2 2 0 1 1-2 2"/>',
  sand: '<path d="M2.500 16c3.500-5 6-7 9.500-7s6 2 9.500 7z"/><path d="M5 20h.010M9 19.500h.010M13 20h.010M17 19.500h.010M12 3v3M8.500 4.500l1 2M15.500 4.500l-1 2" />',
  leap: '<path d="M3 16C6 6 14 3 19 10"/><path d="m20.500 5-.500 6-5.500-1.500M3 20c3-2 5-2 8 0s6 2 10 0"/>',
  jaw: '<path d="M3 9.500C4.500 5 8 3.500 12 3.500s7.500 1.500 9 6l-3-.500-2 3.500-2-3.500-2 3.500-2-3.500-2 3.500-2-3.500zM4.500 15c1.500 3.500 4 5.500 7.500 5.500s6-2 7.500-5.500l-3 .5-2 2-2.500-2-2.500 2-2-2z"/>',
  up: '<path d="m6 11 6-6 6 6M6 17l6-6 6 6M12 11v10"/>',
  flash: '<circle cx="12" cy="12" r="3.500"/><path d="M12 2.500V6M12 18v3.500M2.500 12H6M18 12h3.500M5.300 5.300l2.400 2.400M16.300 16.300l2.400 2.400M18.700 5.300l-2.400 2.400M7.700 16.300l-2.400 2.400"/>',
  jet: '<path d="M21 12c-3-4-7-5-10-3.500-1.500 1-2 2-2 3.500s.500 2.500 2 3.500C14 17 18 16 21 12z"/><path d="M6.500 9.500H2.500M5.500 12H1.500M6.500 14.500H2.500"/>',
  cloak: '<path stroke-dasharray="2.500 3" d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z"/><path d="M8 12c2.500-3.500 5.500-3.500 8 0-2.500 3.500-5.500 3.500-8 0z"/>',
  call: '<path d="M5 10v4h3l5 4V6L8 10z"/><path d="M16 9.500a4 4 0 0 1 0 5M18.500 7a8 8 0 0 1 0 10"/>',
  rush: '<path d="m5 5 7 7-7 7M12 5l7 7-7 7"/>',
  fish: '<path d="M3 12c4-5 10-5 14 0-4 5-10 5-14 0zM17 12l4-3.500v7z"/><path d="M7.500 11.500h.010"/>',
};
export const kitIcon = (i: KitIcon, f: FormId) => svg(i === 'signature' ? ABILITY_GLYPH[f] : KIT_ICON[i]);
/** Where each lives on a keyboard now, and on a controller: X alone, or with a bumper held. */
const keys = (chatty = false) => (settings.simple ? [keyFor('ability'), 'R', /* T is for the other players, when there are any */ chatty ? '8' : 'T'] : ['Space', 'Q', 'R']), PAD = ['X', 'LB', 'RB'];

/** Three abilities, how long until each is back, and the passive over them. Nothing here is touched unless it changed. */
export class AbilityBar {
  readonly el = document.createElement('section'); onUse = (_: number) => {}; onGesture = () => {};
  private readonly slots: HTMLButtonElement[]; private readonly $: Record<string, HTMLElement> = {}; private readonly last: Record<string, string> = {};
  constructor(root: HTMLElement) {
    const e = this.el; e.className = 'kit'; e.id = 'ability-bar'; e.setAttribute('aria-label', 'Abilities');
    e.innerHTML = `<header><p class="kit-rank" data-b="rank" title="Species mastery"><b data-b="rankN"></b><i><u></u></i></p><p class="kit-pass" data-b="pass"><i></i><span>Passive</span><b data-b="passN"></b></p><p class="kit-chain" data-b="chain"></p></header><div class="kit-row">${keys().map((k, i) => `<button class="kit-slot" data-slot="${i + 1}"><i class="kit-ring"><i class="kit-art"></i><em></em></i><b></b><span class="kit-key"><kbd data-pad="${PAD[i]}">${k}</kbd>${i ? '<small>+ X</small>' : ''}</span></button>`).join('')}</div>`;
    root.append(e); e.querySelectorAll<HTMLElement>('[data-b]').forEach((n) => (this.$[n.dataset.b!] = n)); this.slots = [...e.querySelectorAll<HTMLButtonElement>('.kit-slot')];
    settings.onChange(() => this.label());
    this.slots.forEach((b, i) => { b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); this.onGesture(); this.onUse(i); }); b.addEventListener('click', (ev) => { if (ev.detail === 0) { this.onGesture(); b.blur(); this.onUse(i); } }); });
  }
  private chatty = false; /** Signed in or out, which moves the third key. */ chat(on: boolean) { if (on === this.chatty) return; this.chatty = on; this.label(); }
  private label() { const k = keys(this.chatty); this.slots.forEach((b, i) => { const e = b.querySelector('kbd')!; if (e.dataset.key !== undefined) e.dataset.key = k[i]; else e.textContent = k[i]; }); }
  private is(k: string, v: string) { if (this.last[k] === v) return true; this.last[k] = v; return false; }
  frame(m: KitModel | null) {
    if (!m) return; const $ = this.$;
    if (!this.is('rank', `${m.rank}`)) { $.rankN.textContent = `Rank ${m.rank}`; this.el.dataset.rank = String(m.rank); } if (!this.is('k', m.k.toFixed(2))) $.rank.style.setProperty('--k', m.k.toFixed(2));
    if (!this.is('pass', m.passive.name + m.passive.does)) { $.passN.textContent = m.passive.name; $.pass.title = m.passive.does; $.pass.setAttribute('aria-label', `Passive, ${m.passive.name}. ${m.passive.does}`); } if (!this.is('on', String(m.passive.on))) $.pass.classList.toggle('on', m.passive.on); if (!this.is('chain', String(m.chain))) { $.chain.textContent = m.chain ? `Combo ×${m.chain}` : ''; $.chain.classList.toggle('on', m.chain > 0); }
    m.slots.forEach((s, i) => {
      const b = this.slots[i]; if (!this.is(`n${i}`, `${m.form}${s.name}`)) { b.querySelector('b')!.textContent = s.name; b.querySelector('.kit-art')!.innerHTML = kitIcon(s.icon, m.form); b.title = `${s.name}. ${s.does}`; b.setAttribute('aria-label', `${s.name}. ${s.does}`); }
      const cooling = s.left > 0.05, c = cooling ? s.charge.toFixed(2) : '1'; if (!this.is(`c${i}`, c)) b.style.setProperty('--c', c); const t = cooling && s.left > 0.95 ? String(Math.ceil(s.left - 0.05)) : ''; if (!this.is(`t${i}`, t)) b.querySelector('em')!.textContent = t; if (!this.is(`s${i}`, `${cooling}${s.live}${!!t}`)) { b.classList.toggle('cooling', cooling); b.classList.toggle('counting', !!t); b.classList.toggle('live', s.live); }
    });
  }
}
