import { DurableObject } from 'cloudflare:workers';
import { CAPACITY, CLOSED, type PlayerSnapshot, type PlayerState, type ServerMessage } from '../../src/net/protocol';
import { quickChat } from '../../src/net/quickChat';
import type { Env } from './env';
import { isObject } from './http';

const /** Least time between two moves, and between two phrases, of one player. */ MOVE = 45, TALK = 1500, /** Characters: a move is about 250. */ LONGEST = 1024;
/** How far a number may go. Worlds are a few kilometres across at most. */
const REACH = 100_000, SPEED = 500, TURN = Math.PI * 4;

const num = (v: unknown, most: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(-most, v)) : null);
/** Ids and hex colours only: letters, digits and a little punctuation, so nothing can be said with them that would render as markup. */
const word = (v: unknown, most: number) => (typeof v === 'string' ? v.replace(/[^\w:#.-]/g, '').slice(0, most) : '');

/** @returns the move with every field in range, or null if any number in it is missing or is not one. */
export function cleanState(m: Record<string, unknown>): PlayerState | null {
  const x = num(m.x, REACH), y = num(m.y, REACH), z = num(m.z, REACH), yaw = num(m.yaw, TURN), pitch = num(m.pitch, TURN), speed = num(m.speed, SPEED);
  if (x === null || y === null || z === null || yaw === null || pitch === null || speed === null) return null;
  return { x, y, z, yaw, pitch, speed, form: word(m.form, 32), stage: word(m.stage, 24), camo: word(m.camo, 32), color: word(m.color, 16), action: word(m.action, 24) };
}

/** Kept with the socket, so it is still there after the room has slept. */
interface Attachment { player: PlayerSnapshot; /** Pushed out by a newer connection of the same player. */ replaced?: true }

/**
 * One shared stretch of the world and the players in it. Sockets hibernate: with nobody moving the object leaves memory while everybody
 * stays connected, so who is here is always read from the sockets, and only the clocks that slow people down live in memory.
 */
export class WorldRoom extends DurableObject<Env> {
  private readonly moved = new WeakMap<WebSocket, number>();
  /** By player and not by socket, so reconnecting is no way round it. */
  private readonly talked = new Map<string, number>();

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426, headers: { Upgrade: 'websocket' } });
    const id = request.headers.get('X-User-Id'), name = request.headers.get('X-Username'), room = request.headers.get('X-Room-Id');
    if (!id || !name || !room) return new Response('Not from the front door', { status: 400 });
    const { 0: client, 1: server } = new WebSocketPair(), here = this.here(), mine = here.filter(([, p]) => p.id === id), others = here.filter(([, p]) => p.id !== id);

    if (!mine.length && others.length >= CAPACITY) {
      server.accept();
      send(server, { t: 'error', code: 'room_full', message: `This area is full (${CAPACITY}/${CAPACITY}). Exploring solo.` });
      server.close(CLOSED.full, 'room_full');
      return new Response(null, { status: 101, webSocket: client });
    }

    // the same player again: the old socket stops counting before it is closed, so nobody is told they left
    for (const [ws, player] of mine) { ws.serializeAttachment({ player, replaced: true } satisfies Attachment); shut(ws, CLOSED.replaced, 'replaced'); }
    const player: PlayerSnapshot = { ...(mine.at(-1)?.[1] ?? { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0, form: '', stage: '', camo: '', color: '', action: '' }), id, name };
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ player } satisfies Attachment);
    send(server, { t: 'welcome', selfId: id, room, capacity: CAPACITY, players: others.map(([, p]) => p) });
    if (!mine.length) this.tell({ t: 'join', player }, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    if (typeof data !== 'string' || data.length > LONGEST) return;
    const kept = attached(ws);
    if (!kept || kept.replaced) return;
    let m: unknown;
    try { m = JSON.parse(data); } catch { return; }
    if (!isObject(m)) return;
    const { player } = kept, now = Date.now();
    if (m.t === 'state') {
      if (now - (this.moved.get(ws) ?? 0) < MOVE) return;
      const state = cleanState(m);
      if (!state) return;
      this.moved.set(ws, now);
      ws.serializeAttachment({ player: { ...state, id: player.id, name: player.name } } satisfies Attachment);
      this.tell({ t: 'state', id: player.id, ...state }, ws);
    } else if (m.t === 'chat') {
      const phrase = quickChat(m.id);
      if (!phrase || now - (this.talked.get(player.id) ?? 0) < TALK) return;
      for (const [id, at] of this.talked) if (now - at > TALK) this.talked.delete(id);
      this.talked.set(player.id, now);
      this.tell({ t: 'chat', from: player.id, name: player.name, id: phrase.id, at: now });
    } else if (m.t === 'ping') send(ws, { t: 'pong', at: now });
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    this.left(ws);
    shut(ws, code === 1000 || (code >= 3000 && code < 5000) ? code : 1000, '');
  }
  async webSocketError(ws: WebSocket): Promise<void> { this.left(ws); shut(ws, 1011, 'error'); }

  private left(ws: WebSocket) {
    const kept = attached(ws);
    if (!kept || kept.replaced) return;
    ws.serializeAttachment({ ...kept, replaced: true } satisfies Attachment); // an error and a close can both arrive; one goodbye is enough
    if (!this.here(ws).some(([, p]) => p.id === kept.player.id)) this.tell({ t: 'leave', id: kept.player.id }, ws);
  }
  /** Everybody in the room, by the socket they came in through. */
  private here(except?: WebSocket): [WebSocket, PlayerSnapshot][] {
    return this.ctx.getWebSockets().flatMap((ws): [WebSocket, PlayerSnapshot][] => { const a = ws === except ? null : attached(ws); return a && !a.replaced ? [[ws, a.player]] : []; });
  }
  private tell(m: ServerMessage, except?: WebSocket) { const text = JSON.stringify(m); for (const [ws] of this.here(except)) post(ws, text); }
}

const attached = (ws: WebSocket) => ws.deserializeAttachment() as Attachment | null;
/** A socket that is already going away is not worth failing everybody else's message for. */
function post(ws: WebSocket, text: string) { try { ws.send(text); } catch { /* its close is on the way */ } }
const send = (ws: WebSocket, m: ServerMessage) => post(ws, JSON.stringify(m));
function shut(ws: WebSocket, code: number, reason: string) { try { ws.close(code, reason); } catch { /* already shut */ } }
