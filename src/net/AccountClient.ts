import { decode, type SaveData } from '../save/codec';
import { SLOTS, type SaveManager, type SlotId } from '../save/SaveManager';
import { API_URL } from './config';
import { kindly } from './kindWords';
import { mergeProfiles, PROFILE_KEYS, read } from './merge';

const TOKEN = 'echotide.auth.token', USER = 'echotide.auth.user', /** Whose saves are in this browser. */ OWNER = 'echotide.auth.owner', /** Saves put aside for somebody who used this browser before. */ KEPT = (id: string) => `echotide.auth.kept.${id}`;
const WAIT = 15_000, /** After a save made by hand, and the least time between two pushes of an autosave. */ SOON = 1500, EVERY = 60_000, /** How stale the progress in the cloud may get while playing. */ FULL = 300_000;

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
export interface User { id: string; username: string }
export type Outcome = { ok: true; recoveryCode?: string } | { ok: false; error: string };
interface CloudSlot { saveCode: string; meta: unknown; updatedAt: number }
interface Session { user: User; token: string; expiresAt: number; recoveryCode?: string }
interface Cloud { slots: Record<string, CloudSlot>; profile: Record<string, string>; profileUpdatedAt: number }

/** The server answered, and the answer was no. Anything else that goes wrong is the network. */
class Refused extends Error { constructor(readonly status: number, message: string) { super(message); } }
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch { return false; } };
const slotOf = (code: string, d: SaveData): CloudSlot => ({ saveCode: code, meta: { ...d.label, mode: d.mode, form: d.form }, updatedAt: d.at });

/** Who is signed in, and their saves kept the same here and in the cloud. A guest never causes a request. */
export class AccountClient {
  user: User | null = null; sync: SyncState = 'idle'; /** When the cloud last had everything. */ lastSync = 0; /** What went wrong, in words, while `sync` is `error`. */ problem = '';
  private token: string | null = null; private readonly subs = new Set<() => void>(); /** Slots the cloud has yet to hear about. */ private readonly due = new Set<SlotId>(); private timer = 0; private pushed = 0; private full = 0; private running: Promise<boolean> | null = null;
  constructor(private readonly saves: SaveManager) {
    saves.onWrite = (s) => { if (!this.user) return; this.due.add(s); this.plan(/\d/.test(s) ? SOON : Math.max(SOON, this.pushed + EVERY - Date.now())); };
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.due.size) void this.flush(true); }); addEventListener('online', () => { if (this.user && this.sync === 'offline') void this.syncWithCloud(); });
  }
  /** What proves it is them, for the one other thing that talks to the server. */ get bearer() { return this.token; }
  onChange(f: () => void) { this.subs.add(f); return () => this.subs.delete(f); }
  private tell() { for (const f of this.subs) f(); }
  private state(s: SyncState, problem = '') { this.sync = s; this.problem = problem; if (s === 'synced') this.lastSync = Date.now(); this.tell(); }

  // ------------------------------------------------------------ the server
  private async call<T>(method: string, path: string, body?: unknown, token = this.token, keepalive = false): Promise<T> {
    const r = await fetch(`${API_URL}/api${path}`, { method, keepalive, credentials: 'omit', signal: AbortSignal.timeout(WAIT), headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = (await r.json().catch(() => null)) as ({ ok?: boolean; error?: string } & T) | null; if (r.ok && j?.ok) return j; throw new Refused(r.status, j?.error ? kindly(j.error) : 'The cloud couldn’t do that just now. Please try again soon.');
  }
  /** Anything that failed on the way to or from the cloud. The game goes on either way. */
  private failed(e: unknown) {
    if (e instanceof Refused && e.status === 401) this.clear(); else if (e instanceof Refused && e.status < 500) this.state('error', e.message); else this.state('offline');
  }

  // ------------------------------------------------------------ signing in and out
  /** Pick up where the last visit left off, without holding anything up. */
  init() {
    const token = get(TOKEN), username = get(USER); if (!token) return; this.token = token; this.user = { id: get(OWNER) ?? '', username: username ?? 'player' }; this.state('syncing');
    void (async () => { try { const { user } = await this.call<{ user: User }>('GET', '/auth/me', undefined, token); if (this.token !== token) return; this.enter(user, token); await this.syncWithCloud(); } catch (e) { if (this.token === token) this.failed(e); } })();
  }
  signUp(username: string, password: string) { return this.begin('/auth/signup', { username, password }); }
  signIn(username: string, password: string) { return this.begin('/auth/login', { username, password }); }
  recover(username: string, recoveryCode: string, newPassword: string) { return this.begin('/auth/recover', { username, recoveryCode, newPassword }); }
  private async begin(path: string, body: unknown): Promise<Outcome> {
    try { const s = await this.call<Session>('POST', path, body, null); this.enter(s.user, s.token); void this.syncWithCloud(true); return { ok: true, recoveryCode: s.recoveryCode }; }
    catch (e) { return { ok: false, error: e instanceof Refused ? e.message : 'We can’t reach the cloud right now. Check your internet and try again. You can still play as a guest!' }; }
  }
  private enter(user: User, token: string) { this.token = token; this.user = user; put(TOKEN, token); put(USER, user.username); this.adopt(user.id); this.state('syncing'); }
  /** What is in this browser stays in it. */
  async signOut() {
    const token = this.token; if (!token) return; if (this.due.size && this.sync !== 'offline') await Promise.race([this.flush(), new Promise((r) => setTimeout(r, 3000))]); if (this.token === token) this.clear();
    try { await this.call('POST', '/auth/logout', undefined, token); } catch { /* it runs out by itself */ }
  }
  private clear() { clearTimeout(this.timer); this.timer = 0; this.due.clear(); this.token = this.user = null; this.lastSync = this.full = this.pushed = 0; put(TOKEN, null); put(USER, null); this.state('idle'); }
  /** Two people, one browser: the saves of whoever was here before are put aside for them, and never go up as somebody else's. A guest's go to whoever signs in first. */
  private adopt(id: string) {
    const was = get(OWNER); if (was === id) return; const s = this.saves;
    if (was) { const kept = Object.fromEntries(SLOTS.flatMap((k) => { const c = s.code(k); return c ? [[k, c]] : []; })); if (Object.keys(kept).length && put(KEPT(was), JSON.stringify(kept))) { for (const k of SLOTS) put(`echotide.save.${k}`, null); } }
    const mine = read(get(KEPT(id)) ?? undefined); if (mine && typeof mine === 'object' && !Array.isArray(mine)) for (const k of SLOTS) { const c = mine[k]; if (typeof c === 'string' && !s.code(k)) s.receive(k, c); } put(KEPT(id), null); put(OWNER, id); s.onChange();
  }

  // ------------------------------------------------------------ keeping in step
  /** Everything, both ways: the newer of each slot, and all of the progress. @returns whether it worked; it never throws. */
  syncWithCloud(first = false): Promise<boolean> {
    const token = this.token; if (!token) return Promise.resolve(false); return (this.running ??= this.exchange(token, first).finally(() => { this.running = null; if (this.token && this.token !== token) void this.syncWithCloud(true); else if (this.due.size && this.sync === 'synced') this.plan(SOON); }));
  }
  private async exchange(token: string, first: boolean): Promise<boolean> {
    clearTimeout(this.timer); this.timer = 0; this.state('syncing'); const mine = () => this.token === token; let sent: SlotId[] = []; try {
      for (const s of [...this.due]) if (!this.saves.code(s)) { await this.call('DELETE', `/saves/${s}`, undefined, token); if (!mine()) return false; this.due.delete(s); }
      const cloud = await this.call<Cloud>('GET', '/saves', undefined, token); if (!mine()) return false; // nothing waits from here until it is all written down, so no save can slip in between
      const slots = this.mergeSlots(cloud.slots ?? {}, first), profile = this.mergeProfile(cloud.profile ?? {}, first); this.saves.onChange(); sent = [...this.due]; this.due.clear(); this.full = Date.now();
      if (Object.keys(slots).length || profile) { this.pushed = Date.now(); await this.call('PUT', '/saves', { slots, ...(profile ? { profile } : {}) }, token); if (!mine()) return false; } this.state('synced'); return true;
    } catch (e) { if (mine()) { for (const s of sent) this.due.add(s); this.full = 0; this.failed(e); } return false; }
  }
  /** @returns the slots that are newer here. */
  private mergeSlots(cloud: Record<string, CloudSlot>, first: boolean) {
    const up: Record<string, CloudSlot> = {}, S = this.saves, here = (k: SlotId) => { const code = S.code(k), p = code ? decode(code) : null; return code && p?.ok ? { code, d: p.data } : null; }, there = (k: SlotId) => { const c = Object.hasOwn(cloud, k) ? cloud[k] : null, p = c ? decode(c.saveCode) : null; return c ? { code: c.saveCode, /* by the clock that wrote it, which is the one a copy here has too */ at: p?.ok ? p.data.at : c.updatedAt, ok: !!p?.ok } : null; };
    const auto = here('auto'), old = there('auto'), last = Math.max(here('last')?.d.at ?? 0, there('last')?.at ?? 0);
    for (const k of SLOTS) { const a = here(k), b = there(k); if (a && (!b || a.d.at > b.at)) up[k] = slotOf(a.code, a.d); else if (b?.ok && (!a || b.at > a.d.at)) S.receive(k, b.code); }
    /* Signing in after playing a while as a guest: the autosave in the cloud is about to be written over by this one, so it is kept as the last visit. */
    if (first && auto && old?.ok && auto.d.at > old.at && old.at > last && S.receive('last', old.code)) { const d = decode(old.code); if (d.ok) up.last = slotOf(old.code, d.data); }
    return up;
  }
  /** On signing in, what was chosen before (a trail, a crown) wins over what a new browser starts with. @returns all of it, if the cloud is missing any. */
  private mergeProfile(cloud: Record<string, string>, first: boolean) {
    const here: Record<string, string> = {}; for (const k of PROFILE_KEYS) { const v = get(k); if (v !== null) here[k] = v; } const all = first ? mergeProfiles(cloud, here) : mergeProfiles(here, cloud), differs = (o: Record<string, string>) => Object.keys(all).some((k) => all[k] !== o[k]);
    if (differs(here)) { for (const [k, v] of Object.entries(all)) if (v !== here[k]) put(k, v); this.saves.absorb((k) => read(all[k])); } return differs(cloud) ? all : null;
  }

  private plan(ms: number) { const at = Date.now() + ms; if (this.timer && this.at <= at) return; clearTimeout(this.timer); this.at = at; this.timer = window.setTimeout(() => { this.timer = 0; void this.flush(); }, ms); } private at = 0;
  /** Send up the slots that have changed since. */
  private async flush(leaving = false) {
    const token = this.token; if (!token || this.running) return; if (!leaving && Date.now() - this.full > FULL) { await this.syncWithCloud(); return; } clearTimeout(this.timer); this.timer = 0; const sent = [...this.due]; this.due.clear(); if (!sent.length) return; this.pushed = Date.now(); this.state('syncing');
    try {
      const slots: Record<string, CloudSlot> = {}, gone: SlotId[] = []; for (const s of sent) { const code = this.saves.code(s), p = code ? decode(code) : null; if (!code) gone.push(s); else if (p?.ok) slots[s] = slotOf(code, p.data); }
      /* a browser lets only a little be sent by a page that is closing; what does not fit goes up on the next visit */ if (Object.keys(slots).length) await this.call('PUT', '/saves', { slots }, token, leaving); for (const s of gone) await this.call('DELETE', `/saves/${s}`, undefined, token, leaving); if (this.token === token && !this.running) this.state('synced');
    } catch (e) { if (this.token !== token) return; for (const s of sent) this.due.add(s); this.failed(e); }
  }
}
