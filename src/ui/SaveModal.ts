import './saves.css';
import type { Parsed } from '../save/codec';
import type { Result, SaveManager, SlotId } from '../save/SaveManager';
import { DISK } from '../survival/icons';
import { clock } from '../survival/SurvivalHud';
import { TUNING } from '../survival/Difficulty';
import { navHint } from './xbox';
import type { AccountClient } from '../net/AccountClient';
import { cloudLine } from './AccountModal';
import { CLOUD } from './PauseHub';
import { magic } from './Magic';

const NAMED: Record<SlotId, [name: string, empty: string]> = { auto: ['Autosave', 'Saved every half minute as you play'], last: ['Before last load', 'Where you were before a load, or last visit'], '1': ['Slot 1', 'Empty'], '2': ['Slot 2', 'Empty'], '3': ['Slot 3', 'Empty'] };
export const ago = (at: number) => { const s = Math.max(0, (Date.now() - at) / 1000); return s < 60 ? 'Just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Five places to be, and a line of text for carrying one of them to another machine. */
export class SaveModal {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onGesture = () => {}; /** Saved by hand. */ onKept = () => {}; /** Asked to sign in. */ onAccount = () => {}; private readonly note: HTMLElement; private readonly field: HTMLInputElement; /** A slot that has something in it asks once before it is written over. */ private sure: SlotId | null = null;
  constructor(root: HTMLElement, private readonly saves: SaveManager, private readonly account: AccountClient) {
    const e = this.el; e.id = 'save-modal'; e.className = 'sheet saves'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-labelledby', 'saves-title');
    const row = (s: SlotId) => `<li data-slot="${s}"><p><b>${NAMED[s][0]}</b><span></span><small></small></p>${/\d/.test(s) ? `<button data-save="${s}">Save</button>` : ''}<button data-load="${s}">Load</button></li>`;
    e.innerHTML = `<div class="sheet-card"><header>${DISK}<h2 id="saves-title">Saves & Slots</h2><button class="close" aria-label="Close saves">×</button></header><div class="cloud-bar">${CLOUD}<span></span><button data-cloud></button></div><p class="save-note" role="status"></p><ul class="save-list">${(['1', '2', '3', 'auto', 'last'] as SlotId[]).map(row).join('')}</ul>
      <div class="save-code"><h3>Save code</h3><p>One line of text that holds this whole save. Keep it somewhere, or paste it in on another machine.</p><input type="text" data-nav id="save-code" aria-label="Save code" placeholder="Paste a save code here" autocomplete="off" autocapitalize="off" spellcheck="false"><div><button data-code="copy">Copy my code</button><button data-code="paste">Paste</button><button data-code="load">Load this code</button></div></div></div>`;
    e.querySelector('.sheet-card')!.append(navHint()); this.note = e.querySelector('.save-note')!; this.field = e.querySelector('input')!; e.querySelector(`[data-save="1"]`)!.setAttribute('data-nav-first', '');
    e.addEventListener('pointerdown', (v) => { if (v.target === e) this.toggle(false); }); e.addEventListener('click', (v) => { const b = (v.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; this.onGesture(); if (b.classList.contains('close')) this.toggle(false); else if (b.dataset.save) this.save(b.dataset.save as SlotId); else if (b.dataset.load) this.done(saves.load(b.dataset.load as SlotId)); else if ('cloud' in b.dataset) { if (account.user) void account.syncWithCloud(); else this.onAccount(); } else void this.code(b.dataset.code!); }); account.onChange(() => this.cloud()); this.cloud();
    this.field.addEventListener('keydown', (v) => { if (v.key === 'Enter') { v.preventDefault(); void this.code('load'); } }); saves.onChange = () => { if (this.open) this.refresh(); }; root.append(e);
  }
  private say(t: string, bad = false) { this.note.textContent = t; this.note.classList.toggle('bad', bad); }
  private save(s: SlotId) {
    if (this.sure !== s && this.saves.read(s)) { this.sure = s; this.refresh(); this.say(`${NAMED[s][0]} already has a save in it. Press again to write over it`); return; } this.sure = null; const r = this.saves.save(s); this.refresh(); this.say(r.ok ? `Saved to ${NAMED[s][0]}` : r.error, !r.ok); if (r.ok) { magic.burst('save', this.el.querySelector(`[data-save="${s}"]`)); this.onKept(); }
  }
  private done(r: Result) { if (r.ok) this.toggle(false); else { this.sure = null; this.refresh(); this.say(r.error, true); } }
  private async code(k: string) {
    if (k === 'copy') { if (!this.saves.able) { this.say('There is nothing to copy until you are somewhere', true); return; } this.field.value = this.saves.export(); try { await navigator.clipboard.writeText(this.field.value); this.say('Save code copied'); } catch { this.field.focus(); this.field.select(); this.say('Your browser would not copy it. It is selected, so copy it from the box'); } }
    else if (k === 'paste') { try { this.field.value = (await navigator.clipboard.readText()).trim(); this.say(this.field.value ? 'Pasted. Load this code to go there' : 'There is nothing on the clipboard'); } catch { this.field.focus(); this.say('Your browser would not paste. Press and hold the box, or use Ctrl+V'); } }
    else this.done(this.saves.import(this.field.value));
  }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; this.sure = null; if (on) { this.field.value = ''; this.say(''); this.refresh(); this.el.querySelector('.sheet-card')!.scrollTop = 0; } this.el.classList.toggle('on', on); this.onToggle(on); }
  private line(p: Parsed | null, s: SlotId): [string, string] {
    if (!p) return [NAMED[s][1], '']; if (!p.ok) return ['This save is damaged', '']; const d = p.data, L = d.label; return [`${L.name}${L.place && L.place !== L.name ? `, ${L.place}` : ''}`, `${d.mode === 'survival' ? `Survival, ${TUNING[d.difficulty].name}${d.survival ? `, ${clock(d.survival.run.time)}, health ${Math.ceil(d.survival.vitals.health)}` : ''}` : 'Explore'}. ${L.found} found. ${ago(d.at)}`];
  }
  private cloud() {
    const A = this.account, bar = this.el.querySelector<HTMLElement>('.cloud-bar')!, b = bar.querySelector('button')!; bar.dataset.sync = A.user ? A.sync : 'guest'; bar.querySelector('span')!.textContent = A.user ? cloudLine(A) : 'Playing as Guest'; b.textContent = A.user ? 'Sync Now' : 'Sign in for cloud saves'; b.disabled = !!A.user && A.sync === 'syncing';
  }
  refresh() {
    const dead = !this.saves.able; for (const li of this.el.querySelectorAll<HTMLElement>('[data-slot]')) { const s = li.dataset.slot as SlotId, p = this.saves.read(s), [a, b] = this.line(p, s), save = li.querySelector<HTMLButtonElement>('[data-save]'), load = li.querySelector<HTMLButtonElement>('[data-load]')!; li.classList.toggle('empty', !p); li.querySelector('span')!.innerHTML = esc(a); li.querySelector('small')!.innerHTML = esc(b); load.disabled = !p?.ok; load.setAttribute('aria-label', `Load ${NAMED[s][0]}`); if (save) { save.disabled = dead; save.textContent = this.sure === s ? 'Overwrite?' : 'Save'; save.classList.toggle('sure', this.sure === s); save.setAttribute('aria-label', `${this.sure === s ? 'Write over' : 'Save to'} ${NAMED[s][0]}`); } }
    this.el.querySelector<HTMLButtonElement>('[data-code=copy]')!.disabled = dead;
  }
}
