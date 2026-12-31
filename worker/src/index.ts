import { ROOM } from '../../src/net/protocol';
import { login, logout, me, recover, sessionFor, signup } from './auth';
import type { Env } from './env';
import { HttpError, json, preflight, withCors } from './http';
import { sweep } from './limits';
import { deleteSave, getSaves, putSaves } from './saves';

export { WorldRoom } from './WorldRoom';

type Handler = (request: Request, env: Env) => Response | Promise<Response>;
const ROUTES: Record<string, Record<string, Handler>> = {
  '/api/health': { GET: () => json({ ok: true, service: 'echotide-mp', phase: 2 }) },
  '/api/auth/signup': { POST: signup },
  '/api/auth/login': { POST: login },
  '/api/auth/logout': { POST: logout },
  '/api/auth/me': { GET: me },
  '/api/auth/recover': { POST: recover },
  '/api/ws': { GET: join },
  '/api/saves': { GET: getSaves, PUT: putSaves },
};

/** Into a room. A browser cannot put headers on a WebSocket, so the token comes in the address, and goes no further than this. */
async function join(request: Request, env: Env): Promise<Response> {
  if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') throw new HttpError(426, 'This is for WebSockets.', { Upgrade: 'websocket' });
  const q = new URL(request.url).searchParams, asked = q.get('room') ?? '', room = ROOM.test(asked) ? asked.toLowerCase() : 'ocean:home';
  const { user } = await sessionFor(q.get('token'), env);
  return env.ROOMS.getByName(room).fetch(new Request('https://room/', { headers: { Upgrade: 'websocket', 'X-User-Id': user.id, 'X-Username': user.username, 'X-Room-Id': room } }));
}

async function route(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url), slot = /^\/api\/saves\/([\w-]+)$/.exec(pathname)?.[1];
  const methods: Record<string, Handler> | undefined = slot ? { DELETE: (r, e) => deleteSave(r, e, slot) } : Object.hasOwn(ROUTES, pathname) ? ROUTES[pathname] : undefined;
  if (!methods) throw new HttpError(404, 'There is nothing here.');
  if (!Object.hasOwn(methods, request.method)) throw new HttpError(405, 'That cannot be done here.', { Allow: Object.keys(methods).join(', ') });
  return methods[request.method](request, env);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') return withCors(request, preflight());
    if (Math.random() < 0.01) ctx.waitUntil(sweep(env).catch(() => { /* next time */ }));
    try {
      const response = await route(request, env);
      return response.status === 101 ? response : withCors(request, response); // a socket cannot be wrapped, and has no use for CORS
    } catch (e) {
      if (e instanceof HttpError) return withCors(request, json({ ok: false, error: e.message }, e.status, e.headers));
      console.error('Unhandled', e instanceof Error ? e.stack : e);
      return withCors(request, json({ ok: false, error: 'Something went wrong. Please try again.' }, 500));
    }
  },
};
