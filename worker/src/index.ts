import { login, logout, me, recover, signup } from './auth';
import type { Env } from './env';
import { HttpError, json, preflight, withCors } from './http';
import { sweep } from './limits';
import { deleteSave, getSaves, putSaves } from './saves';

export { WorldRoom } from './WorldRoom';

type Handler = (request: Request, env: Env) => Response | Promise<Response>;
const ROUTES: Record<string, Record<string, Handler>> = {
  '/api/health': { GET: () => json({ ok: true, service: 'echotide-mp', phase: 1 }) },
  '/api/auth/signup': { POST: signup },
  '/api/auth/login': { POST: login },
  '/api/auth/logout': { POST: logout },
  '/api/auth/me': { GET: me },
  '/api/auth/recover': { POST: recover },
  '/api/saves': { GET: getSaves, PUT: putSaves },
};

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
      return withCors(request, await route(request, env));
    } catch (e) {
      if (e instanceof HttpError) return withCors(request, json({ ok: false, error: e.message }, e.status, e.headers));
      console.error('Unhandled', e instanceof Error ? e.stack : e);
      return withCors(request, json({ ok: false, error: 'Something went wrong. Please try again.' }, 500));
    }
  },
};
