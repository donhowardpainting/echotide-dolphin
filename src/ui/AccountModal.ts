import './account.css';
import type { AccountClient, Outcome } from '../net/AccountClient';
import { CLOUD } from './PauseHub';
import { ago } from './SaveModal';
import { navHint } from './xbox';

type Tab = 'signin' | 'signup' | 'recover';
const TABS: [Tab, string][] = [['signin', 'Sign In'], ['signup', 'Create Account'], ['recover', 'Recover']];
const NAME = /^[a-zA-Z0-9_]{3,16}$/, CODE = /^ECHO[A-Z0-9]{12}$/;
/** How the saves stand, in one line. */
export const cloudLine = (A: AccountClient) => { const at = `@${A.user?.username}`; return A.sync === 'syncing' ? `Syncing as ${at}` : A.sync === 'offline' ? `Offline as ${at}. Saves stay here for now` : A.sync === 'error' ? A.problem : `Cloud synced as ${at}`; };

const field = (tab: Tab, name: string, label: string, more: string, hint = '') => `<label class="acc-field" for="acc-${tab}-${name}"><b>${label}</b><input data-nav id="acc-${tab}-${name}" name="${name}" ${more} autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="${name === 'password' && tab === 'signup' ? 'next' : name === 'username' || name === 'code' ? 'next' : 'go'}">${hint ? `<small>${hint}</small>` : ''}</label>`;
const user = (tab: Tab, hint = '') => field(tab, 'username', 'Username', 'type="text" maxlength="16" autocomplete="username"', hint), pass = (tab: Tab, name: string, label: string, auto: string) => field(tab, name, label, `type="password" maxlength="128" autocomplete="${auto}"`);
const form = (tab: Tab, inside: string, go: string, after = '') => `<form data-form="${tab}" role="tabpanel" aria-labelledby="acc-tab-${tab}" novalidate>${inside}<p class="acc-error" role="alert"></p><button type="submit" class="acc-go">${go}</button>${after}</form>`;

/** Signing in, making an account, getting back into one, and how the cloud is doing. Playing never needs any of it. */
export class AccountModal {
  readonly el = document.createElement('section'); open = false; onToggle = (_: boolean) => {}; onGesture = () => {}; /** Asked for the list of saves. */ onSaves = () => {};
  private tab: Tab = 'signin'; private busy = false; /** Shown once, and kept on the screen until the player says it is written down. */ private secret = ''; private shown = ''; /** The player asked for this sync, so its end is worth a little celebration. */ private cheer = false;
  constructor(root: HTMLElement, private readonly account: AccountClient) {
    const e = this.el; e.id = 'account-modal'; e.className = 'sheet account'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-labelledby', 'account-title');
    e.innerHTML = `<div class="sheet-card"><header>${CLOUD}<h2 id="account-title">Account & Cloud</h2><button class="close" aria-label="Close account">×</button></header>
      <div data-view="guest"><div class="acc-hello"><p>Welcome to the water.</p><p class="acc-say">With an account, your saves can follow you anywhere. It’s optional, and guests can always play.</p></div><div class="acc-tabs" role="tablist" aria-label="Account">${TABS.map(([id, t]) => `<button role="tab" id="acc-tab-${id}" data-tab="${id}">${t}</button>`).join('')}</div>
        ${form('signin', user('signin') + pass('signin', 'password', 'Password', 'current-password'), 'Sign In', '<button type="button" class="acc-link" data-tab="recover">Forgot password?</button>')}
        ${form('signup', user('signup', '3-16 letters, numbers or _. Please don’t use your real name') + pass('signup', 'password', 'Password (6 or more characters)', 'new-password') + pass('signup', 'confirm', 'Password again', 'new-password') + '<p class="acc-say">No email required - you’ll get a one-time recovery code.</p>', 'Create Account')}
        ${form('recover', user('recover') + field('recover', 'code', 'Recovery code', 'type="text" maxlength="24" placeholder="ECHO-XXXX-XXXX-XXXX" autocomplete="off"') + pass('recover', 'password', 'New password (6 or more characters)', 'new-password'), 'Set New Password')}</div>
      <div data-view="code"><h3>Save Your Recovery Code</h3><p class="acc-say">This is the only way back in if you forget your password. Write it down or take a picture. It is shown only once.</p><output class="acc-code" aria-label="Recovery code"></output><button type="button" class="acc-second" data-do="copy">Copy Code</button><button type="button" class="acc-go" data-do="saved">I saved my code - Continue</button></div>
      <div data-view="user"><div class="acc-who"><b></b><span class="acc-pill" role="status"></span></div><p class="acc-say acc-when"></p><p class="acc-say acc-mp" hidden></p><p class="acc-error" role="alert"></p><button type="button" class="acc-go" data-do="sync">Sync Now</button><button type="button" class="acc-second" data-do="saves">Open Saves</button><button type="button" class="acc-second" data-do="out">Sign Out</button><p class="acc-say">Signing out leaves the saves on this device where they are.</p></div></div>`;
    e.querySelector('.sheet-card')!.append(navHint()); e.addEventListener('pointerdown', (v) => { if (v.target === e && !this.secret) this.toggle(false); });
    e.addEventListener('click', (v) => { const b = (v.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; this.onGesture(); if (b.classList.contains('close')) this.toggle(false); else if (b.dataset.tab) this.pick(b.dataset.tab as Tab); else if (b.dataset.do) this.act(b.dataset.do); });
    for (const f of e.querySelectorAll('form')) f.addEventListener('submit', (v) => { v.preventDefault(); void this.submit(f); }); account.onChange(() => this.draw()); this.draw(); this.$('.acc-pill').addEventListener('animationend', (v) => (v.currentTarget as HTMLElement).classList.remove('bloom')); root.append(e);
  }
  private $<T extends HTMLElement = HTMLElement>(q: string) { return this.el.querySelector<T>(q)!; }
  private pick(t: Tab) { const name = this.value(this.tab, 'username'); this.tab = t; const box = this.$<HTMLInputElement>(`#acc-${t}-username`); if (name && !box.value) box.value = name; this.say(''); this.draw(); }
  private value(t: Tab, name: string) { return this.$<HTMLInputElement>(`#acc-${t}-${name}`).value; }
  private say(text: string) { for (const p of this.el.querySelectorAll('form .acc-error')) p.textContent = text; }
  /** @returns what is wrong with it and where, before anything is sent. */
  private check(t: Tab): [name: string, says: string] | null {
    const v = (n: string) => this.value(t, n); if (!NAME.test(v('username').trim())) return ['username', 'Usernames need 3 to 16 letters, numbers or _, with no spaces. Want to try another?']; if (t === 'recover' && !CODE.test(v('code').toUpperCase().replace(/[^A-Z0-9]/g, ''))) return ['code', 'Hmm, that code isn’t quite right. A recovery code looks like ECHO-XXXX-XXXX-XXXX.'];
    if (v('password').length < 6) return ['password', t === 'signin' && !v('password') ? 'Don’t forget to type your password.' : 'Passwords need 6 or more letters, numbers or symbols.']; return t === 'signup' && v('password') !== v('confirm') ? ['confirm', 'Those two passwords aren’t quite the same. Want to type them again?'] : null;
  }
  private async submit(f: HTMLFormElement) {
    if (this.busy) return; const t = f.dataset.form as Tab, wrong = this.check(t); if (wrong) { this.say(wrong[1]); this.$(`#acc-${t}-${wrong[0]}`).focus(); return; }
    const A = this.account, name = this.value(t, 'username').trim(), password = this.value(t, 'password'); this.say(''); this.busy = true; this.draw(); let r: Outcome;
    try { r = await (t === 'signin' ? A.signIn(name, password) : t === 'signup' ? A.signUp(name, password) : A.recover(name, this.value(t, 'code').trim(), password)); } finally { this.busy = false; }
    if (!r.ok) { this.draw(); this.say(r.error); return; } this.secret = r.recoveryCode ?? ''; this.cheer = true; this.tab = 'signin'; for (const i of this.el.querySelectorAll('input')) i.value = ''; this.draw();
  }
  private act(k: string) {
    if (k === 'copy') void this.copy(); else if (k === 'saved') { this.secret = ''; this.draw(); } else if (k === 'sync') { this.cheer = true; void this.account.syncWithCloud(); } else if (k === 'saves') this.onSaves(); else if (k === 'out') void this.leave();
  }
  private async leave() { if (this.busy) return; this.busy = true; this.cheer = false; this.draw(); try { await this.account.signOut(); } finally { this.busy = false; this.draw(); } }
  private async copy() {
    const b = this.$('[data-do=copy]'); try { await navigator.clipboard.writeText(this.secret); b.textContent = 'Copied!'; } catch { getSelection()?.selectAllChildren(this.$('.acc-code')); b.textContent = 'Selected. Copy it from here'; } setTimeout(() => { b.textContent = 'Copy Code'; }, 2500);
  }
  /** Whether there is company, in a line. */ online(text: string) { const p = this.$('.acc-mp'); p.textContent = text; p.hidden = !text; }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; this.say(''); if (!on && !this.secret) this.cheer = false; if (on) this.$('.sheet-card').scrollTop = 0; else for (const i of this.el.querySelectorAll<HTMLInputElement>('input[type=password]')) i.value = ''; this.el.classList.toggle('on', on); this.shown = ''; this.draw(); this.onToggle(on); }
  /** One soft bloom on the pill when a sync the player asked for comes good. After signing up it waits until the recovery code has been put away. */
  private celebrate(seen: boolean) {
    const s = this.account.sync, pill = this.$('.acc-pill'); if (!seen) pill.classList.remove('bloom'); if (s === 'offline' || s === 'error') this.cheer = false; if (!seen || !this.cheer || s !== 'synced') return; this.cheer = false; pill.classList.add('bloom');
  }
  private draw() {
    const A = this.account, view = this.secret ? 'code' : A.user ? 'user' : 'guest'; for (const v of this.el.querySelectorAll<HTMLElement>('[data-view]')) v.hidden = v.dataset.view !== view; for (const f of this.el.querySelectorAll<HTMLFormElement>('form')) { f.hidden = f.dataset.form !== this.tab; f.querySelector<HTMLButtonElement>('.acc-go')!.disabled = this.busy; f.setAttribute('aria-busy', String(this.busy)); }
    for (const b of this.el.querySelectorAll('[role=tab]')) b.setAttribute('aria-selected', String((b as HTMLElement).dataset.tab === this.tab)); this.$('.acc-code').textContent = this.secret;
    this.celebrate(view === 'user' && this.open);
    if (A.user) {
      const off = A.sync === 'offline', bad = A.sync === 'error', pill = this.$('.acc-pill'); this.$('.acc-who b').textContent = `@${A.user.username}`; pill.dataset.sync = A.sync; pill.textContent = A.sync === 'syncing' ? 'Syncing' : off ? 'Offline' : bad ? 'Not synced' : 'Synced'; this.$('.acc-when').textContent = `${A.lastSync ? `Last synced: ${ago(A.lastSync).toLowerCase()}.` : 'Not synced yet this visit.'}${off ? ' Your saves are safe on this device and go up when you are back online.' : ''}`; this.$('[data-view=user] .acc-error').textContent = A.problem; this.$<HTMLButtonElement>('[data-do=sync]').disabled = A.sync === 'syncing'; this.$<HTMLButtonElement>('[data-do=out]').disabled = this.busy;
    }
    /* Start in the first box where there is a keyboard; on glass that would bring one up over everything. */ const at = view === 'guest' ? (matchMedia('(pointer: coarse)').matches ? `#acc-tab-${this.tab}` : `#acc-${this.tab}-username`) : view === 'code' ? '[data-do=copy]' : '[data-do=saves]', key = `${view} ${this.tab}`; if (!this.open || key === this.shown) return; this.shown = key;
    for (const n of this.el.querySelectorAll('[data-nav-first]')) n.removeAttribute('data-nav-first'); const first = this.$(at); first.setAttribute('data-nav-first', ''); first.focus({ preventScroll: true });
  }
}
