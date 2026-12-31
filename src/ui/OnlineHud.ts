import './online.css';
import type { AccountClient } from '../net/AccountClient';
import type { MultiplayerClient, Player } from '../net/MultiplayerClient';
import type { ChatMessage } from '../net/protocol';
import { QUICK_CHAT, quickChat, type QuickChatId } from '../net/quickChat';
import { speciesOf } from '../net/remoteLook';
import { navHint } from './xbox';

const RECENT = 4, /** Seconds a notice stays. */ NOTICE = 6;
interface Row { el: HTMLLIElement; name: HTMLElement; kind: HTMLElement; mute: HTMLButtonElement; report: HTMLButtonElement }
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** How it stands, in one line, for the pill and for the account sheet. */
export const onlineLine = (mp: MultiplayerClient) => (mp.status === 'online' ? `Online · ${mp.count}/${mp.capacity}` : mp.status === 'connecting' ? 'Connecting...' : 'Offline');
export const accountLine = (mp: MultiplayerClient) => `Multiplayer: ${mp.status === 'online' ? `Online (${mp.count}/${mp.capacity} in area)` : mp.status === 'connecting' ? 'Connecting...' : 'Offline'}`;

/**
 * Who else is here, and twelve things to say to them. There is nowhere in it to type, on purpose. Names come from the server as plain text and
 * are only ever set as text.
 */
export class OnlineHud {
  readonly pill = make('button', 'online-pill'); readonly el = make('section', 'online'); open = false; onToggle = (_: boolean) => {}; onGesture = () => {};
  private readonly $: Record<string, HTMLElement> = {}; private readonly rows = new Map<string, Row>(); private readonly phrases: HTMLButtonElement[] = []; /** What is in the feed now, and the last thing said while it was being looked at, which pops in. */ private readonly lines = new Map<ChatMessage, HTMLLIElement>(); private newest: ChatMessage | null = null; private noticeT = 0; private hushed = false; private stale = true;
  constructor(private readonly root: HTMLElement, private readonly mp: MultiplayerClient, private readonly account: AccountClient, private readonly nameOf: (form: string, stage: string) => string = speciesOf) {
    const p = this.pill, e = this.el; p.id = 'online-pill'; p.type = 'button'; p.hidden = true; p.setAttribute('aria-haspopup', 'dialog'); p.setAttribute('aria-controls', 'online-panel'); p.innerHTML = '<i></i><span class="op-word"></span><span class="op-count"></span>'; root.querySelector('.tr')!.prepend(p);
    e.id = 'online-panel'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-labelledby', 'online-title'); e.innerHTML = `<header><h2 id="online-title">Online & Quick-Chat</h2><kbd>T</kbd><button type="button" class="close" aria-label="Close online">×</button></header>
      <div class="on-state"><p data-o="state" role="status"></p><button type="button" class="on-switch" data-o="switch"></button></div><p class="on-notice" data-o="notice" role="status"></p><div class="on-chat" data-o="grid" role="group" aria-label="Quick-chat"></div>
      <h3>Lately</h3><ol class="on-feed" data-o="feed" aria-live="polite"></ol><h3 data-o="here"></h3><ul class="on-players" data-o="players"></ul>`; e.querySelectorAll<HTMLElement>('[data-o]').forEach((n) => (this.$[n.dataset.o!] = n)); e.append(navHint());
    for (const q of QUICK_CHAT) { const b = make('button'); b.type = 'button'; b.dataset.chat = q.id; b.append(make('i', '', q.icon), make('span', '', q.text)); b.addEventListener('click', () => this.say(q.id)); this.phrases.push(b); this.$.grid.append(b); } this.phrases[0].setAttribute('data-nav-first', '');
    p.addEventListener('click', () => { this.onGesture(); p.blur(); this.toggle(); }); e.querySelector('.close')!.addEventListener('click', () => { this.onGesture(); this.toggle(false); }); this.$.switch.addEventListener('click', () => { this.onGesture(); mp.setEnabled(!this.trying); });
    const redo = () => { this.stale = true; this.draw(); }; mp.onPlayersChange(redo); mp.onStatusChange(redo); account.onChange(redo); mp.onChat((c) => { this.newest = this.open ? c : null; if (!mp.isMuted(c.from) && c.from !== mp.selfId && !this.open) this.pill.classList.add('news'); redo(); }); root.append(e); this.draw();
  }
  /** It is on, or would be if it could. */ private get trying() { return this.mp.enabled && !(this.mp.status === 'offline' && this.mp.note.includes('another window')); }
  toggle(on = !this.open) { if (on && !this.account.user) return; if (on === this.open) return; this.open = on; this.el.classList.toggle('on', on); this.root.classList.toggle('chatting', on); this.pill.setAttribute('aria-expanded', String(on)); if (on) { this.pill.classList.remove('news'); this.el.scrollTop = 0; this.lines.clear(); this.$.feed.replaceChildren(); this.newest = null; this.stale = true; this.draw(); } else this.notice(''); this.onToggle(on); }
  frame(dt: number) { if (this.noticeT > 0 && (this.noticeT -= dt) <= 0) this.notice(''); if (this.open && this.hushed !== this.quiet) this.hush(); }
  private get quiet() { return this.mp.status !== 'online' || this.mp.hush > 0; }
  /** Greyed and not disabled, so whoever is on a button with a controller stays on it. */
  private hush() { this.hushed = this.quiet; for (const b of this.phrases) b.setAttribute('aria-disabled', String(this.hushed)); }
  private say(id: QuickChatId) { this.onGesture(); this.mp.sendQuickChat(id); this.hush(); }
  private notice(text: string) { this.$.notice.textContent = text; this.noticeT = text ? NOTICE : 0; }

  private draw() {
    const mp = this.mp, s = mp.status, on = !!this.account.user, p = this.pill; if (!on && this.open) this.toggle(false); p.hidden = !on; p.dataset.status = s; p.children[1].textContent = s === 'online' ? 'Online · ' : s === 'connecting' ? 'Connecting...' : 'Offline'; p.children[2].textContent = s === 'online' ? `${mp.count}/${mp.capacity}` : ''; p.setAttribute('aria-label', `${onlineLine(mp)}. Players and quick-chat`);
    if (!this.open || !this.stale) return; this.stale = false; const $ = this.$, here = [...mp.players.values()].sort((a, b) => a.name.localeCompare(b.name));
    $.state.textContent = s === 'offline' ? `${mp.note || (mp.enabled ? 'Offline for now. We’ll keep trying to reconnect' : 'You’re offline. Enjoy exploring solo')}` : onlineLine(mp); $.state.dataset.status = s; $.switch.textContent = this.trying ? 'Go Offline' : 'Go Online'; $.here.textContent = `Players here (${mp.count}/${mp.capacity})`; this.hush();
    const said = mp.feed.filter((c) => !mp.isMuted(c.from)).slice(-RECENT); /* lines already up are left alone, or they would all pop again */ for (const [c, l] of this.lines) if (!said.includes(c)) { l.remove(); this.lines.delete(c); } $.feed.querySelector('.on-none')?.remove(); said.forEach((c, i) => { const l = this.line(c), at = $.feed.children[i]; if (at !== l) $.feed.insertBefore(l, at ?? null); }); if (!said.length) $.feed.append(make('li', 'on-none', 'Nobody has said anything yet'));
    for (const [id, r] of this.rows) if (!mp.players.has(id)) { r.el.remove(); this.rows.delete(id); } here.forEach((h, i) => { const r = this.row(h), at = $.players.children[i]; if (at !== r.el) $.players.insertBefore(r.el, at ?? null); });
    $.players.querySelector('.on-none')?.remove(); if (!here.length) $.players.append(make('li', 'on-none', s === 'online' ? 'Only you, so far' : 'Go online to see who is about'));
  }
  private line(c: ChatMessage): HTMLLIElement {
    let l = this.lines.get(c); if (l) return l; const q = quickChat(c.id)!; l = make('li', c === this.newest ? 'fresh' : ''); l.append(make('b', '', c.from === this.mp.selfId ? 'You' : `@${c.name}`), ` ${q.icon} ${q.text}`); l.addEventListener('animationend', () => l.classList.remove('fresh')); this.lines.set(c, l); return l;
  }
  private row(p: Player): Row {
    let r = this.rows.get(p.id); if (!r) {
      const el = make('li'), who = make('div'), name = make('b'), kind = make('small'), mute = make('button'), report = make('button', 'on-report', 'Report'); el.dataset.player = p.id; mute.type = report.type = 'button'; mute.dataset.do = 'mute'; report.dataset.do = 'report'; who.append(name, kind); el.append(who, mute, report); r = { el, name, kind, mute, report }; this.rows.set(p.id, r); const id = p.id, at = `@${p.name}`;
      mute.addEventListener('click', () => { this.onGesture(); const was = this.mp.isMuted(id); if (was) this.mp.unmute(id); else this.mp.mute(id); this.notice(was ? `${at} can be heard again` : `${at} is muted. You will not see what they say`); });
      report.addEventListener('click', () => { this.onGesture(); this.mp.report(id); this.notice(`Reported and muted ${at} on this device. If something felt wrong, tell a grown-up you trust`); });
    }
    const m = this.mp.isMuted(p.id), at = `@${p.name}`; r.name.textContent = at; r.kind.textContent = m ? `${this.nameOf(p.form, p.stage)}, muted` : this.nameOf(p.form, p.stage); r.el.classList.toggle('muted', m); r.mute.textContent = m ? 'Unmute' : 'Mute'; r.mute.setAttribute('aria-label', `${m ? 'Unmute' : 'Mute'} ${at}`); r.report.setAttribute('aria-label', `Report ${at}`); return r;
  }
}
