import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { CAPACITY, CLOSED, ROOM, type PlayerSnapshot, type PlayerState } from '../../src/net/protocol';
import { quickChat } from '../../src/net/quickChat';

/**
 * The server as the game sees it, in one file and with nothing to install: who a token belongs to, an empty set of saves, and rooms that pass
 * moves and phrases round by the same rules as `worker/src/WorldRoom.ts`. WebSockets are RFC 6455 by hand, text frames only.
 */
interface Peer { sock: Duplex; room: string; player: PlayerSnapshot; movedAt: number; gone: boolean }
export interface TestUser { id: string; username: string }
export interface MpServer { url: string; peers: Peer[]; /** Every message that came in, as sent. */ heard: { from: string; m: Record<string, unknown> }[]; /** Say something as the server. */ tell(username: string, m: unknown): void; stop(): Promise<void> }

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Content-Type, Authorization', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS', 'content-type': 'application/json' };
const frame = (op: number, data: Buffer) => { const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })(); return Buffer.concat([head, data]); };
const closing = (code: number, why: string) => { const b = Buffer.alloc(2 + Buffer.byteLength(why)); b.writeUInt16BE(code); b.write(why, 2); return frame(8, b); };

/** @returns a reader that takes bytes as they come and gives back whole frames. */
function reader(on: (op: number, data: Buffer) => void) {
  let buf = Buffer.alloc(0), parts: Buffer[] = [], kind = 0;
  return (chunk: Buffer) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return; let n = buf[1] & 127, at = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10; }
      const masked = !!(buf[1] & 128), mask = masked ? buf.subarray(at, at + 4) : null; if (masked) at += 4; if (buf.length < at + n) return; const data = Buffer.from(buf.subarray(at, at + n)), op = buf[0] & 15, fin = !!(buf[0] & 128); buf = buf.subarray(at + n); if (mask) for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
      if (op >= 8) { on(op, data); continue; } if (op) { kind = op; parts = []; } parts.push(data); if (fin) on(kind, Buffer.concat(parts));
    }
  };
}

export async function mpServer(users: Record<string, TestUser>, port = 0): Promise<MpServer> {
  const peers: Peer[] = [], heard: MpServer['heard'] = [], socks = new Set<Duplex>(), spoke = new Map<string, number>(), send = (p: Peer, m: unknown) => { if (!p.gone && p.sock.writable) p.sock.write(frame(1, Buffer.from(JSON.stringify(m)))); };
  const others = (p: Peer) => peers.filter((o) => o !== p && o.room === p.room), leave = (p: Peer, quiet = false) => { if (p.gone) return; p.gone = true; peers.splice(peers.indexOf(p), 1); if (!quiet) for (const o of others(p)) send(o, { t: 'leave', id: p.player.id }); };
  const http = createServer((q, r) => {
    const say = (status: number, body?: unknown) => { r.writeHead(status, CORS); r.end(body === undefined ? undefined : JSON.stringify(body)); }, path = new URL(q.url!, 'http://x').pathname, user = users[(q.headers.authorization ?? '').replace('Bearer ', '')]; q.resume(); if (q.method === 'OPTIONS') { say(204); return; }
    if (path === '/api/health') say(200, { ok: true, service: 'echotide-mp', phase: 2 }); else if (!user) say(401, { ok: false, error: 'Please sign in again.' }); else if (path === '/api/auth/me') say(200, { ok: true, user, expiresAt: Date.now() + 1e9 }); else if (path === '/api/auth/logout') say(200, { ok: true });
    else if (path === '/api/saves') say(200, q.method === 'GET' ? { ok: true, slots: {}, profile: {}, profileUpdatedAt: 0 } : { ok: true, syncedAt: Date.now() }); else say(404, { ok: false, error: 'There is nothing here.' });
  });
  http.on('connection', (s) => { socks.add(s); s.on('close', () => socks.delete(s)); });
  http.on('upgrade', (q: IncomingMessage, sock: Duplex) => {
    const u = new URL(q.url!, 'http://x'), user = users[u.searchParams.get('token') ?? ''], asked = u.searchParams.get('room') ?? '', room = ROOM.test(asked) ? asked.toLowerCase() : 'ocean:home'; sock.on('error', () => { /* it closes next */ });
    if (u.pathname !== '/api/ws' || !user) { sock.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); return; }
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(`${q.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n\r\n`);
    const me: Peer = { sock, room, movedAt: 0, gone: false, player: { id: user.id, name: user.username, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0, form: '', stage: '', camo: '', color: '', action: '' } }, here = others(me), mine = here.filter((o) => o.player.id === user.id), rest = here.filter((o) => o.player.id !== user.id);
    if (!mine.length && rest.length >= CAPACITY) { send(me, { t: 'error', code: 'room_full', message: `This area is full (${CAPACITY}/${CAPACITY}). Exploring solo.` }); sock.end(closing(CLOSED.full, 'room_full')); return; }
    for (const o of mine) { leave(o, true); o.sock.end(closing(CLOSED.replaced, 'replaced')); } peers.push(me); send(me, { t: 'welcome', selfId: user.id, room, capacity: CAPACITY, players: rest.map((o) => o.player) }); if (!mine.length) for (const o of rest) send(o, { t: 'join', player: me.player });
    sock.on('data', reader((op, data) => {
      if (op === 8) { leave(me); sock.end(frame(8, data)); return; } if (op === 9) { sock.write(frame(10, data)); return; } if (op !== 1 || me.gone) return; let m: Record<string, unknown>; try { m = JSON.parse(data.toString()); } catch { return; } heard.push({ from: user.username, m }); const now = Date.now();
      if (m.t === 'ping') send(me, { t: 'pong', at: now });
      else if (m.t === 'state') { const { t: _t, ...s } = m, nums = ['x', 'y', 'z', 'yaw', 'pitch', 'speed'].every((k) => Number.isFinite(s[k])); if (!nums || now - me.movedAt < 45) return; me.movedAt = now; Object.assign(me.player, s as unknown as PlayerState, { id: user.id, name: user.username }); for (const o of others(me)) send(o, { t: 'state', ...s, id: user.id }); }
      else if (m.t === 'chat') { const phrase = quickChat(m.id); if (!phrase || now - (spoke.get(user.id) ?? 0) < 1500) return; spoke.set(user.id, now); for (const o of peers.filter((o) => o.room === me.room)) send(o, { t: 'chat', from: user.id, name: user.username, id: phrase.id, at: now }); }
    })); sock.on('close', () => leave(me));
  });
  await new Promise<void>((ok) => http.listen(port, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`, peers, heard, tell: (name, m) => { for (const p of peers) if (p.player.name === name) send(p, m); }, stop: () => new Promise((ok) => { http.close(() => ok()); for (const s of socks) s.destroy(); }) };
}
