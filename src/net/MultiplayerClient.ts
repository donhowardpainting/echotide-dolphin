import type { AccountClient } from './AccountClient';
import { wsUrl } from './config';
import { CAPACITY, CLOSED, type ChatMessage, type ClientMessage, type PlayerSnapshot, type PlayerState, type ServerMessage } from './protocol';
import { quickChat, type QuickChatId } from './quickChat';

const ENABLED = 'echotide.mp.enabled', MUTED = 'echotide.mp.muted';
const /** Between two moves, and between two when nothing has moved. */ MOVE = 80, REST = 1000, /** A new room has to be wanted this long. */ SETTLE = 600, BACKOFF = [2, 5, 10, 20, 30].map((s) => s * 1000), /** Until a full area is tried again. */ FULL = 30_000;
const PING = 25_000, /** Not a word in this long, and the line is dead whatever the browser says. A hidden tab may only get to ask once a minute. */ SILENT = 100_000, /** A connection that lasted this long was a good one. */ GOOD = 10_000, /** The server passes on one phrase in 1.5 s; a little more, so none is lost to the clock. */ TALK = 1600, KEEP = 24;

export type Status = 'offline' | 'connecting' | 'online';
/** Somebody else, as last heard of. `n` counts what has been heard, and `at` is when. */
export interface Player extends PlayerSnapshot { at: number; n: number }
/** Where this player is and what they are, or null while they are between places. */
export type Here = { room: string; state: PlayerState } | null;

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const list = (): string[] => { try { const v: unknown = JSON.parse(get(MUTED) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };
const whole = (p: PlayerState) => [p.x, p.y, p.z, p.yaw, p.pitch, p.speed].every(Number.isFinite);
const near = (v: number) => Math.round(v * 1000) / 1000;
class Signal<A extends unknown[]> { private readonly to = new Set<(...a: A) => void>(); on = (f: (...a: A) => void) => { this.to.add(f); return () => { this.to.delete(f); }; }; tell(...a: A) { for (const f of this.to) f(...a); } }

/**
 * The other players in the same waters. It runs by itself for whoever is signed in and has not gone offline, follows them from area to
 * area, and comes back after any trouble. Nothing here ever holds the game up: with no server it is simply a game for one.
 */
export class MultiplayerClient {
  status: Status = 'offline'; /** Why not, in words, if there is more to say than that. */ note = ''; /** The room being shared now. */ room: string | null = null; selfId = ''; capacity = CAPACITY;
  enabled = get(ENABLED) !== '0'; readonly players = new Map<string, Player>(); /** The last things said, oldest first. */ readonly feed: ChatMessage[] = [];
  private readonly muted = new Set(list()); private readonly changed = new Signal<[]>(); private readonly said = new Signal<[ChatMessage]>(); private readonly stated = new Signal<[Status]>();
  readonly onPlayersChange = this.changed.on; readonly onChat = this.said.on; readonly onStatusChange = this.stated.on;
  private ws: WebSocket | null = null; private token: string | null = null; /** The server has been heard from about this token. */ private known: string | null = null; private target = ''; private wanted = ''; private wantedAt = 0; private tries = 0; private nextAt = 0; private openedAt = 0; private heardAt = 0; private pingedAt = 0; private sentAt = 0; private sent = ''; private spokeAt = -1e9; /** Another window has the seat; only being asked to will take it back. */ private yielded = false;

  constructor(private readonly account: AccountClient, private readonly here: () => Here) {
    account.onChange(() => this.tick()); addEventListener('online', () => { this.nextAt = 0; }); /* frames stop in a hidden tab, and the others should not see a ghost */ setInterval(() => this.tick(), REST);
  }
  /** You and everybody else, for the pill. */ get count() { return this.status === 'online' ? this.players.size + 1 : 0; }
  /** Milliseconds until another phrase will be passed on. */ get hush() { return Math.max(0, this.spokeAt + TALK - Date.now()); }

  // ------------------------------------------------------------ what the player asks for
  setEnabled(on: boolean) { this.enabled = on; put(ENABLED, on ? '1' : '0'); this.yielded = false; this.tries = 0; this.nextAt = 0; if (!on) this.drop(); this.state(this.status, ''); this.tick(); }
  /** @returns whether it was sent. It is heard here when the server passes it round, like everybody else's. */
  sendQuickChat(id: QuickChatId): boolean { if (this.status !== 'online' || !quickChat(id) || this.hush > 0) return false; if (!this.send({ t: 'chat', id })) return false; this.spokeAt = Date.now(); return true; }
  isMuted(id: string) { return this.muted.has(id); }
  mute(id: string) { this.muted.add(id); this.keep(); } unmute(id: string) { this.muted.delete(id); this.keep(); }
  /** For now a report stays on this device: it mutes them, and there is nobody at the other end to send it to. */
  report(id: string) { this.mute(id); }
  private keep() { put(MUTED, JSON.stringify([...this.muted])); this.changed.tell(); }

  // ------------------------------------------------------------ the line
  /** Every frame, and every second whatever happens: keep to the right room, and say where we are. */
  tick() {
    const now = Date.now(), A = this.account, token = A.user ? A.bearer : null; if (token !== this.token) { this.token = token; this.known = null; this.yielded = false; this.tries = 0; this.nextAt = 0; this.drop(); this.state('offline'); }
    if (!token || !this.enabled || this.yielded) { if (this.ws) this.drop(); this.state('offline', this.note); return; }
    /* wait for the first word on whether the token is still good */ if (this.known !== token) { if (A.sync === 'syncing') return; this.known = token; }
    const at = this.here(); if (at && at.room !== this.wanted) { this.wanted = at.room; this.wantedAt = now; } if (!this.wanted) return;
    if (this.wanted !== this.target && (!this.target || now - this.wantedAt >= SETTLE)) { this.target = this.wanted; this.tries = 0; this.nextAt = 0; this.drop(); }
    if (!this.ws) { if (now >= this.nextAt && navigator.onLine !== false) this.connect(token); return; }
    if (now - this.heardAt > SILENT) { this.lost(); return; } if (this.status !== 'online') return; if (now - this.pingedAt > PING) { this.pingedAt = now; this.send({ t: 'ping' }); }
    if (at && at.room === this.room) this.move(at.state, now);
  }
  private move(p: PlayerState, now: number) {
    if (now - this.sentAt < MOVE || !whole(p)) return; const s: PlayerState = { ...p, x: near(p.x), y: near(p.y), z: near(p.z), yaw: near(p.yaw), pitch: near(p.pitch), speed: near(p.speed) }, text = JSON.stringify(s); if (text === this.sent && now - this.sentAt < REST) return;
    /* a line this far behind gets the next move instead of this one */ if (this.ws!.bufferedAmount > 8192) return; if (this.send({ t: 'state', ...s })) { this.sent = text; this.sentAt = now; }
  }
  private send(m: ClientMessage) { const w = this.ws; if (!w || w.readyState !== WebSocket.OPEN) return false; try { w.send(JSON.stringify(m)); return true; } catch { return false; } }

  private connect(token: string) {
    const room = this.target; let ws: WebSocket; try { ws = new WebSocket(wsUrl(room, token)); } catch { this.lost(); return; } this.ws = ws; this.openedAt = this.heardAt = this.pingedAt = Date.now(); this.state('connecting', this.note);
    ws.onmessage = (e) => { if (this.ws !== ws || typeof e.data !== 'string') return; this.heardAt = Date.now(); let m: ServerMessage; try { m = JSON.parse(e.data) as ServerMessage; } catch { return; } if (m && typeof m === 'object') this.hear(m); };
    ws.onclose = (e) => { if (this.ws === ws) this.lost(e.code); };
  }
  /** Gone without being asked to. */
  private lost(code = 0) {
    const good = this.status === 'online' && Date.now() - this.openedAt > GOOD; this.drop(); if (code === CLOSED.replaced) { this.yielded = true; this.state('offline', 'You’re already playing in another window. Want to play here instead? Press Go Online'); return; }
    if (code === CLOSED.full) { this.nextAt = Date.now() + FULL; this.state('offline', 'This area is full right now. You can explore solo while we look for a spot'); return; } if (good) this.tries = 0; this.nextAt = Date.now() + BACKOFF[Math.min(this.tries++, BACKOFF.length - 1)]; this.state('offline');
  }
  private drop() { const w = this.ws; this.ws = null; this.room = null; this.sent = ''; this.sentAt = 0; if (w) { w.onmessage = w.onclose = null; try { w.close(1000); } catch { /* it was never open */ } } if (this.players.size) { this.players.clear(); this.changed.tell(); } }
  private state(s: Status, note = '') { if (s === this.status && note === this.note) return; this.status = s; this.note = note; this.stated.tell(s); }

  private hear(m: ServerMessage) {
    const P = this.players; switch (m.t) {
      case 'welcome': this.selfId = m.selfId; this.room = this.target; this.capacity = m.capacity; P.clear(); for (const p of m.players) this.meet(p); this.state('online'); this.changed.tell(); break;
      case 'join': this.meet(m.player); this.changed.tell(); break;
      case 'leave': if (P.delete(m.id)) this.changed.tell(); break;
      case 'state': { const p = P.get(m.id); if (!p || !whole(m)) break; const other = p.form !== m.form || p.stage !== m.stage; p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch; p.speed = m.speed; p.form = m.form; p.stage = m.stage; p.camo = m.camo; p.color = m.color; p.action = m.action; p.at = performance.now(); p.n++; if (other) this.changed.tell(); break; }
      case 'chat': { if (!quickChat(m.id)) break; const c: ChatMessage = { from: m.from, name: m.name, id: m.id, at: m.at }; this.feed.push(c); if (this.feed.length > KEEP) this.feed.shift(); this.said.tell(c); break; }
      default: break; /* a full room says so again as it closes, and a pong has already been heard */
    }
  }
  private meet(p: PlayerSnapshot) { if (p.id !== this.selfId && whole(p)) this.players.set(p.id, { ...p, at: performance.now(), n: 0 }); }
}
